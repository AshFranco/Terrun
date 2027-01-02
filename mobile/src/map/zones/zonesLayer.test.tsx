import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { TurboModuleRegistry, View } from 'react-native';

import {
  ApiError,
  ZONES_BBOX_STALE_MS,
  apiClient,
  type ZoneFeature,
  type ZoneFeatureCollection,
  type ZoneStatus,
} from '@/api';
import { sessionStore } from '@/state';
import { darkColors, opacity } from '@/theme';

import MapScreen from '../../../app/(tabs)/map';
import {
  FREE_ZONE_FILL_OPACITY_BY_ZOOM,
  FREE_ZONE_LINE_OPACITY_BY_ZOOM,
  FREE_ZONE_LINE_WIDTH_BY_ZOOM,
  ZonesLayer,
  computeOverscanBounds,
  estimateZonesInBounds,
  extractPressedZoneH3,
  formatOverscanViewport,
  isViewportInsideCoveredBounds,
  toZonesGeoJson,
} from './index';

const mockPush = jest.fn();
const capturedLayers: Record<string, Record<string, unknown>> = {};
const capturedSources: Record<string, Record<string, unknown>> = {};
const capturedImages: { current: Record<string, unknown> | null } = { current: null };
const capturedMapProps: { current: Record<string, unknown> | null } = { current: null };

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-location', () => ({
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({
    status: 'undetermined',
    canAskAgain: true,
    granted: false,
    expires: 'never',
  })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => {
    throw new Error('no fix');
  }),
  hasServicesEnabledAsync: jest.fn(async () => true),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
}));

jest.mock('@expo/vector-icons', () => {
  const mockReact = jest.requireActual<typeof import('react')>('react');
  const rn = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Ionicons: (props: Record<string, unknown>) => mockReact.createElement(rn.View, props),
  };
});

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void | (() => void)) => {
    const mockReact = jest.requireActual<typeof import('react')>('react');
    mockReact.useEffect(() => effect(), [effect]);
  },
}));

jest.mock('@maplibre/maplibre-react-native', () => {
  const mockReact = jest.requireActual<typeof import('react')>('react');
  const rn = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    Map: (props: Record<string, unknown> & { children?: React.ReactNode }) => {
      capturedMapProps.current = props;
      return mockReact.createElement(
        rn.View,
        { testID: 'fake-maplibre-map' },
        props.children as React.ReactNode,
      );
    },
    Camera: () => null,
    UserLocation: () => null,
    Images: (props: { images: Record<string, unknown> }) => {
      capturedImages.current = props.images;
      return null;
    },
    GeoJSONSource: (
      props: Record<string, unknown> & { id: string; children?: React.ReactNode },
    ) => {
      capturedSources[props.id] = props;
      return mockReact.createElement(
        rn.View,
        { testID: typeof props.testID === 'string' ? props.testID : props.id },
        props.children as React.ReactNode,
      );
    },
    Layer: (props: Record<string, unknown> & { id: string }) => {
      capturedLayers[props.id] = props;
      return mockReact.createElement(rn.View, { testID: props.id });
    },
  };
});

const originalTurboGet = TurboModuleRegistry.get.bind(TurboModuleRegistry);

const H3_FREE = '894c6b2d1a0ffff';
const H3_PROGRESS = '894c6b2d1a1ffff';
const H3_CONQUERED = '894c6b2d1a2ffff';
const H3_OWNED = '894c6b2d1a3ffff';
const H3_OTHER = '894c6b2d1a4ffff';

const SAMPLE_RING: number[][] = [
  [-69.94, 18.46],
  [-69.939, 18.46],
  [-69.9385, 18.461],
  [-69.939, 18.462],
  [-69.94, 18.462],
  [-69.9405, 18.461],
  [-69.94, 18.46],
];

function makeFeature(h3: string, status: ZoneStatus): ZoneFeature {
  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [SAMPLE_RING],
    },
    properties: {
      h3,
      status,
      myProgress: status === 'free' ? 0 : status === 'in_progress' ? 3 : 6,
      isConquered: status === 'conquered' || status === 'owned_by_me',
      owner: null,
      pointsExpireOn: null,
    },
  };
}

const SAMPLE_COLLECTION: ZoneFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    makeFeature(H3_FREE, 'free'),
    makeFeature(H3_PROGRESS, 'in_progress'),
    makeFeature(H3_CONQUERED, 'conquered'),
    makeFeature(H3_OWNED, 'owned_by_me'),
    makeFeature(H3_OTHER, 'owned_by_other'),
  ],
};

function resetCaptures(): void {
  for (const key of Object.keys(capturedLayers)) {
    delete capturedLayers[key];
  }
  for (const key of Object.keys(capturedSources)) {
    delete capturedSources[key];
  }
  capturedImages.current = null;
  capturedMapProps.current = null;
}

describe('zoneMapData pure GeoJSON helpers (CTZ-43, D-62)', () => {
  it('filters invalid H3 indexes and malformed geometries safely', () => {
    const geo = toZonesGeoJson({
      type: 'FeatureCollection',
      features: [
        makeFeature(H3_OWNED.toUpperCase(), 'owned_by_me'),
        makeFeature('../bad', 'free'),
        {
          ...makeFeature(H3_FREE, 'free'),
          geometry: { type: 'Polygon', coordinates: [[[-69.94, 18.46]]] },
        },
      ],
    });

    expect(geo.features).toHaveLength(1);
    expect(geo.features[0]?.properties.h3).toBe(H3_OWNED);
  });

  it('synthesizes free H3 cells for an empty API response and merges touched with untouched cells (D-89)', () => {
    const santoDomingoBounds: [number, number, number, number] = [-69.944, 18.46, -69.936, 18.468];

    // 1. Empty API response -> fills visible resolution-9 cells as `free`
    const fromEmpty = toZonesGeoJson(
      { type: 'FeatureCollection', features: [] },
      { bounds: santoDomingoBounds, resolution: 9 },
    );
    expect(fromEmpty.features.length).toBeGreaterThan(5);
    expect(fromEmpty.features.every((f) => f.properties.status === 'free')).toBe(true);

    // 2. Mixed response -> touched cell keeps its API status and is NOT duplicated as `free`
    const firstVisibleH3 = fromEmpty.features[0]!.properties.h3;
    const fromMixed = toZonesGeoJson(
      {
        type: 'FeatureCollection',
        features: [makeFeature(firstVisibleH3, 'owned_by_me')],
      },
      { bounds: santoDomingoBounds, resolution: 9 },
    );
    const matching = fromMixed.features.filter((f) => f.properties.h3 === firstVisibleH3);
    expect(matching).toHaveLength(1);
    expect(matching[0]?.properties.status).toBe('owned_by_me');
    expect(fromMixed.features.filter((f) => f.properties.status === 'free').length).toBe(
      fromEmpty.features.length - 1,
    );

    // 3. Undefined collection (422 BBOX_TOO_LARGE / not loaded) -> zero cells computed
    const fromOversized = toZonesGeoJson(undefined, { bounds: santoDomingoBounds, resolution: 9 });
    expect(fromOversized.features).toHaveLength(0);
  });

  it('extracts only valid lowercase H3 indexes from pressed features', () => {
    expect(
      extractPressedZoneH3([
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [0, 0] },
          properties: { h3: 'x' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [0, 0] },
          properties: { h3: H3_CONQUERED.toUpperCase() },
        },
      ]),
    ).toBe(H3_CONQUERED);
    expect(extractPressedZoneH3(undefined)).toBeNull();
  });

  it('expands street viewports with overscan prefetch, clamps zoomed-out viewports below 2000 zones, and deduplicates multi-sector boundsList', () => {
    const streetBounds: [number, number, number, number] = [-69.944, 18.46, -69.936, 18.468];
    const overscan = computeOverscanBounds(streetBounds, 9);
    expect(overscan[0]).toBeLessThan(streetBounds[0]);
    expect(overscan[1]).toBeLessThan(streetBounds[1]);
    expect(overscan[2]).toBeGreaterThan(streetBounds[2]);
    expect(overscan[3]).toBeGreaterThan(streetBounds[3]);
    expect(isViewportInsideCoveredBounds(streetBounds, overscan)).toBe(true);
    expect(isViewportInsideCoveredBounds([-69.9435, 18.4605, -69.9355, 18.4685], overscan)).toBe(
      true,
    );

    // Oversized bbox (> 2000 zones) is NOT inflated further
    const hugeBounds: [number, number, number, number] = [-70.5, 18.0, -69.2, 19.0];
    expect(estimateZonesInBounds(hugeBounds, 9)).toBeGreaterThan(2000);
    expect(computeOverscanBounds(hugeBounds, 9)).toEqual(hugeBounds);

    // Multi-sector boundsList deduplicates overlapping H3 cells cleanly
    const adjacentBounds: [number, number, number, number] = [-69.94, 18.46, -69.932, 18.468];
    const multi = toZonesGeoJson(
      { type: 'FeatureCollection', features: [] },
      { boundsList: [adjacentBounds, streetBounds], resolution: 9 },
    );
    const uniqueIds = new Set(multi.features.map((f) => f.properties.h3));
    expect(uniqueIds.size).toBe(multi.features.length);
  });
});

describe('free zones close to the 2,000-zone limit (CTZ-43, RNF-05)', () => {
  type Bounds = [number, number, number, number];
  const EMPTY: ZoneFeatureCollection = { type: 'FeatureCollection', features: [] };

  /** A portrait view of Santo Domingo that holds about `zones` zones, by the server's estimate. */
  function viewWith(zones: number, centerLng = -69.94): Bounds {
    const at = (height: number): Bounds => [
      centerLng - height / 4,
      18.47 - height / 2,
      centerLng + height / 4,
      18.47 + height / 2,
    ];
    let low = 0.001;
    let high = 0.24;
    for (let step = 0; step < 40; step += 1) {
      const middle = (low + high) / 2;
      if (estimateZonesInBounds(at(middle), 9) < zones) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return at(low);
  }

  const freeIn = (boundsList: Bounds[]) =>
    toZonesGeoJson(EMPTY, { boundsList, resolution: 9 }).features.map((f) => f.properties.h3);

  it('estimates the zones the view really holds, like the server', () => {
    // With the world average area it gave 25 % fewer in Santo Domingo
    for (const zones of [1700, 1900]) {
      const real = freeIn([viewWith(zones)]).length;
      expect(Math.abs(real - zones) / zones).toBeLessThan(0.1);
    }
  });

  it.each([100, 340, 400, 1000, 1500])(
    'prefetches around a view of %i zones without going over the limit',
    (zones) => {
      const overscan = computeOverscanBounds(viewWith(zones), 9) as Bounds;

      expect(estimateZonesInBounds(overscan, 9)).toBeLessThanOrEqual(1551);
      expect(freeIn([overscan]).length).toBeGreaterThanOrEqual(zones);
    },
  );

  it.each([1560, 1700, 1850, 1990])(
    'draws a view of %i zones without prefetching around it',
    (zones) => {
      const view = viewWith(zones);

      expect(computeOverscanBounds(view, 9)).toEqual(view);
      expect(freeIn([view]).length).toBeGreaterThanOrEqual(zones * 0.99);
    },
  );

  it('stops at 2,000 zones with several sectors and keeps the newest one complete', () => {
    const newest = viewWith(1500);
    const older = [viewWith(1500, -70.05), viewWith(1500, -70.16)];

    const drawn = freeIn([newest, ...older]);

    expect(drawn).toHaveLength(2000);
    expect(new Set(drawn).size).toBe(2000);
    const drawnSet = new Set(drawn);
    expect(freeIn([newest]).every((h3) => drawnSet.has(h3))).toBe(true);
  });
});

describe('ZonesLayer D-62 visual patterns and interaction (CTZ-43)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    resetCaptures();
  });

  it('registers D-62 pattern images and configures all 5 territory states using theme tokens only', () => {
    const onSelectZone = jest.fn();

    render(
      <View>
        <ZonesLayer
          collection={SAMPLE_COLLECTION}
          selectedH3={H3_OWNED}
          onSelectZone={onSelectZone}
        />
      </View>,
    );

    expect(Object.keys(capturedImages.current ?? {})).toEqual(
      expect.arrayContaining([
        'terrun-zone-dots-dark',
        'terrun-zone-stripes-dark',
        'terrun-zone-owned-dark',
        'terrun-zone-atRisk-dark',
      ]),
    );

    // D-62 & D-69 checks: no state relies on color alone, and free cells interpolate smoothly by zoom
    expect(capturedLayers['terrun-zones-fill-free']?.paint).toEqual(
      expect.objectContaining({
        'fill-color': darkColors.territory.free,
        'fill-opacity': FREE_ZONE_FILL_OPACITY_BY_ZOOM,
      }),
    );
    expect(capturedLayers['terrun-zones-outline-free']?.paint).toEqual(
      expect.objectContaining({
        'line-color': darkColors.territory.free,
        'line-width': FREE_ZONE_LINE_WIDTH_BY_ZOOM,
        'line-opacity': FREE_ZONE_LINE_OPACITY_BY_ZOOM,
      }),
    );
    expect(capturedLayers['terrun-zones-outline-in_progress']?.paint).toEqual(
      expect.objectContaining({
        'line-color': darkColors.territory.progress,
        'line-dasharray': [4, 4],
      }),
    );
    expect(capturedLayers['terrun-zones-pattern-conquered']?.paint).toEqual(
      expect.objectContaining({ 'fill-pattern': 'terrun-zone-dots-dark' }),
    );
    expect(capturedLayers['terrun-zones-pattern-owned_by_other']?.paint).toEqual(
      expect.objectContaining({ 'fill-pattern': 'terrun-zone-stripes-dark' }),
    );
    expect(capturedLayers['terrun-zones-pattern-owned_by_me']).toBeUndefined();
    expect(capturedLayers['terrun-zones-inner-owned']?.paint).toEqual(
      expect.objectContaining({ 'line-color': darkColors.territory.own }),
    );
    expect(capturedLayers['terrun-zones-outline-at_risk']?.paint).toEqual(
      expect.objectContaining({ 'line-dasharray': [6, 3] }),
    );
    expect(capturedLayers['terrun-zones-badges-lead']?.layout).toEqual(
      expect.objectContaining({
        'icon-image': [
          'match',
          ['get', 'state'],
          'at_risk',
          'terrun-zone-atRisk-dark',
          'terrun-zone-owned-dark',
        ],
      }),
    );
    expect(capturedLayers['terrun-zones-selected-halo']?.paint).toEqual(
      expect.objectContaining({
        'line-color': darkColors.text.primary,
      }),
    );

    // Pressing a hexagon invokes onSelectZone with validated lowercase H3
    const onPress = capturedSources['terrun-zones-source']?.onPress as (event: unknown) => void;
    onPress({
      nativeEvent: {
        features: [{ properties: { h3: H3_OTHER.toUpperCase() } }],
      },
    });
    expect(onSelectZone).toHaveBeenCalledWith(H3_OTHER);
  });
});

describe('owned and conquered zones from afar (CTZ-54, RF-19)', () => {
  beforeEach(resetCaptures);

  /** Value of a linear `interpolate` curve at a zoom, like MapLibre computes it. */
  function at(curve: unknown, zoom: number): number {
    const stops = (curve as unknown[]).slice(3) as number[];
    const last = stops.length - 2;
    if (zoom <= stops[0]!) return stops[1]!;
    if (zoom >= stops[last]!) return stops[last + 1]!;
    let i = 0;
    while (zoom > stops[i + 2]!) i += 2;
    const ratio = (zoom - stops[i]!) / (stops[i + 2]! - stops[i]!);
    return stops[i + 1]! + ratio * (stops[i + 3]! - stops[i + 1]!);
  }

  const paint = (id: string) => capturedLayers[id]?.paint as Record<string, unknown>;

  it('differ in fill and border while the dots and the clock are too small to read', () => {
    render(<ZonesLayer collection={SAMPLE_COLLECTION} />);
    for (const zoom of [11.5, 12, 12.5]) {
      const ownedFill = at(paint('terrun-zones-afar-fill-owned_by_me')['fill-opacity'], zoom);
      const conqueredFill = at(paint('terrun-zones-afar-fill-conquered')['fill-opacity'], zoom);
      expect(ownedFill).toBeGreaterThanOrEqual(2 * conqueredFill);
    }
    expect(paint('terrun-zones-afar-outline-owned_by_me')['line-width']).toBeGreaterThanOrEqual(
      2 * (paint('terrun-zones-afar-outline-conquered')['line-width'] as number),
    );
  });

  it('leave their place to the street view', () => {
    render(<ZonesLayer collection={SAMPLE_COLLECTION} />);
    expect(at(paint('terrun-zones-afar-fill-owned_by_me')['fill-opacity'], 13.05)).toBe(0);
    expect(at(paint('terrun-zones-fill-owned_by_me')['fill-opacity'], 13.05)).toBe(
      opacity.fillZoneOwned,
    );
  });

  it('go under the streets and the water of the Terrun style', () => {
    render(<ZonesLayer collection={SAMPLE_COLLECTION} />);
    expect(capturedLayers['terrun-zones-fill-owned_by_me']?.beforeId).toBe('highway_path');
    expect(capturedLayers['terrun-zones-outline-owned_by_me']?.beforeId).toBe('water');
    expect(capturedLayers['terrun-zones-afar-fill-owned_by_me']?.beforeId).toBe(
      'terrun-sea-from-afar',
    );
  });
});

describe('P-07 MapScreen with CTZ-43 zones layer integration', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    resetCaptures();
    jest.spyOn(TurboModuleRegistry, 'get').mockImplementation((name: string) => {
      if (name === 'MLRNMapViewModule') {
        return {} as never;
      }
      return originalTurboGet(name);
    });
    await act(async () => {
      await sessionStore.getState().setSession({
        accessToken: 'jwt-map',
        accessTokenExpiresAt: '2030-01-01T00:15:00Z',
        refreshToken: 'refresh-map',
        refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
        user: {
          id: '01937c6a-5555-7000-8000-000000000043',
          email: 'corredor@terrun.test',
          displayName: 'Corredor',
          handle: 'corredor',
          isEmailVerified: true,
          role: 'runner',
        },
      });
    });
  });

  function renderMapScreen() {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <QueryClientProvider client={qc}>
        <MapScreen />
      </QueryClientProvider>,
    );
    return { ...view, qc };
  }

  function emitViewport(bounds: [number, number, number, number]): void {
    const onRegionDidChange = capturedMapProps.current?.onRegionDidChange as (
      event: unknown,
    ) => void;
    act(() => {
      onRegionDidChange({
        nativeEvent: {
          center: [-69.94, 18.46],
          zoom: 14,
          bearing: 0,
          pitch: 0,
          bounds,
          animated: false,
          userInteraction: true,
        },
      });
    });
  }

  it('prefetches the overscanned bbox, skips redundant API requests for micro-pans inside the covered margin, and opens P-13 when tapping a hexagon', async () => {
    let zoneRequests = 0;
    const getSpy = jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return { territory: { zoneResolution: 9 } };
      }
      zoneRequests += 1;
      return SAMPLE_COLLECTION;
    });
    const { qc } = renderMapScreen();

    const initialVisible: [number, number, number, number] = [-69.95, 18.45, -69.93, 18.47];
    const expectedOverscan = formatOverscanViewport(initialVisible, 9);
    emitViewport(initialVisible);

    await waitFor(() =>
      expect(getSpy).toHaveBeenCalledWith(
        '/api/v1/zones',
        expect.objectContaining({
          query: { bbox: expectedOverscan.bboxParam },
        }),
      ),
    );
    expect(zoneRequests).toBe(1);

    // Small pan still inside the inner safe region of `expectedOverscan` -> 0 additional API requests!
    emitViewport([-69.948, 18.452, -69.928, 18.472]);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 140));
    });
    expect(zoneRequests).toBe(1);

    const onPress = capturedSources['terrun-zones-source']?.onPress as (event: unknown) => void;
    act(() => {
      onPress({ nativeEvent: { features: [{ properties: { h3: H3_CONQUERED } }] } });
    });

    expect(mockPush).toHaveBeenCalledWith(`/zone/${H3_CONQUERED}`);
    qc.clear();
  });

  it('does not send a duplicate request when panning mid-load during a slow (~300 ms) response', async () => {
    let zoneRequests = 0;
    jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return { territory: { zoneResolution: 9 } };
      }
      zoneRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 300));
      return SAMPLE_COLLECTION;
    });
    const { qc } = renderMapScreen();

    emitViewport([-69.95, 18.45, -69.93, 18.47]);
    await waitFor(() => expect(zoneRequests).toBe(1));

    // Pan slightly at ~60 ms while the initial 300 ms request is STILL in flight (`query.isFetching === true`)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    emitViewport([-69.948, 18.452, -69.928, 18.472]);

    // Wait past both the 90 ms debounce AND the full 300 ms response settlement
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 340));
    });

    expect(zoneRequests).toBe(1);
    const data = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
    expect(data?.features?.length).toBeGreaterThan(0);
    qc.clear();
  });

  it('refetches zones on a small pan once cached data is older than 30 s (ZONES_BBOX_STALE_MS)', async () => {
    let fakeNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    let zoneRequests = 0;
    const getSpy = jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return { territory: { zoneResolution: 9 } };
      }
      zoneRequests += 1;
      return SAMPLE_COLLECTION;
    });
    const { qc } = renderMapScreen();

    emitViewport([-69.95, 18.45, -69.93, 18.47]);
    await waitFor(() => {
      const data = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
      expect(data?.features?.length).toBeGreaterThan(0);
    });
    expect(zoneRequests).toBe(1);

    // 1. At +5 s (< 30 s): small pan inside overscan is still fresh -> 0 extra requests
    fakeNow += 5_000;
    emitViewport([-69.949, 18.451, -69.929, 18.471]);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 140));
    });
    expect(zoneRequests).toBe(1);

    // 2. Past 30 s (> ZONES_BBOX_STALE_MS): small pan inside the old overscan MUST refresh from API
    fakeNow += ZONES_BBOX_STALE_MS + 1_000;
    const stalePanBounds: [number, number, number, number] = [-69.948, 18.452, -69.928, 18.472];
    const expectedStaleOverscan = formatOverscanViewport(stalePanBounds, 9);
    emitViewport(stalePanBounds);

    await waitFor(() => expect(zoneRequests).toBe(2));
    expect(getSpy).toHaveBeenLastCalledWith(
      '/api/v1/zones',
      expect.objectContaining({
        query: { bbox: expectedStaleOverscan.bboxParam },
      }),
    );
    qc.clear();
  });

  it('renders free H3 hexagons from an empty API response and opens P-13 when tapping one', async () => {
    jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return {
          territory: { zoneResolution: 9, conquestThreshold: 5, ownershipWindowDays: 30 },
          activity: {
            maxPoints: 20000,
            maxDurationH: 6,
            autoPauseSpeedMps: 0.5,
            autoPauseDelayS: 10,
            autoResumeSpeedMps: 1,
          },
          xp: { levelCurve: { base: 100, exponent: 1.5 } },
          privacy: { routeTrimM: 200 },
        };
      }
      return { type: 'FeatureCollection', features: [] };
    });
    const { qc } = renderMapScreen();

    emitViewport([-69.944, 18.46, -69.936, 18.468]);

    await waitFor(() => {
      const data = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
      expect(data?.features?.length).toBeGreaterThan(5);
    });

    const data = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
    const freeH3 = (data.features[0]?.properties as { h3: string }).h3;
    expect((data.features[0]?.properties as { status: string }).status).toBe('free');

    const onPress = capturedSources['terrun-zones-source']?.onPress as (event: unknown) => void;
    act(() => {
      onPress({ nativeEvent: { features: [{ properties: { h3: freeH3 } }] } });
    });
    expect(mockPush).toHaveBeenCalledWith(`/zone/${freeH3}`);
    qc.clear();
  });

  it('opens and closes the legend without leaving the map (CTZ-54)', async () => {
    jest.spyOn(apiClient, 'get').mockResolvedValue(SAMPLE_COLLECTION);
    const { qc } = renderMapScreen();

    expect(screen.queryByTestId('map-legend')).toBeNull();
    fireEvent.press(screen.getByLabelText('Ver leyenda del mapa'));
    expect(screen.getByTestId('map-legend')).toBeTruthy();
    expect(screen.getByTestId('fake-maplibre-map')).toBeTruthy();

    fireEvent.press(screen.getByTestId('map-legend-close'));
    expect(screen.queryByTestId('map-legend')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    qc.clear();
  });

  it('shows the Spanish zoom-in banner without computing free cells when GET /zones returns 422 BBOX_TOO_LARGE', async () => {
    jest
      .spyOn(apiClient, 'get')
      .mockRejectedValue(new ApiError({ status: 422, code: 'BBOX_TOO_LARGE' }));
    const { qc } = renderMapScreen();

    emitViewport([-70.5, 18.0, -69.2, 19.0]);

    await waitFor(() => expect(screen.getByTestId('map-zones-zoom-in-banner')).toBeTruthy());
    expect(screen.getByText('Acerca el mapa para ver las zonas.')).toBeTruthy();
    expect(screen.queryByTestId('map-zones-error-banner')).toBeNull();
    const data = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
    expect(data.features).toHaveLength(0);
    qc.clear();
  });

  it('shows a non-blocking retry banner when GET /zones fails with a network or server error', async () => {
    let zoneCalls = 0;
    jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return { territory: { zoneResolution: 9 } };
      }
      zoneCalls += 1;
      if (zoneCalls === 1) {
        throw new ApiError({ status: 500, code: 'INTERNAL_ERROR' });
      }
      return SAMPLE_COLLECTION;
    });
    const { qc } = renderMapScreen();

    emitViewport([-69.95, 18.45, -69.93, 18.47]);

    await waitFor(() => expect(screen.getByTestId('map-zones-error-banner')).toBeTruthy());

    fireEvent.press(screen.getByTestId('map-zones-retry-button'));

    await waitFor(() => expect(zoneCalls).toBe(2));
    await waitFor(() => expect(screen.queryByTestId('map-zones-error-banner')).toBeNull());
    qc.clear();
  });

  it('shows a single retry button when both map style and zones fail offline and retries both on tap', async () => {
    let zoneCalls = 0;
    jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return { territory: { zoneResolution: 9 } };
      }
      zoneCalls += 1;
      if (zoneCalls === 1) {
        throw new TypeError('Network request failed');
      }
      return SAMPLE_COLLECTION;
    });
    const { qc } = renderMapScreen();

    emitViewport([-69.95, 18.45, -69.93, 18.47]);
    await waitFor(() => expect(screen.getByTestId('map-zones-error-banner')).toBeTruthy());

    // Simulate MapLibre style load failing offline: only the map style retry banner stays visible.
    const onDidFailLoadingMap = capturedMapProps.current?.onDidFailLoadingMap as
      (() => void) | undefined;
    act(() => {
      onDidFailLoadingMap?.();
    });

    await waitFor(() => expect(screen.getByTestId('map-style-error-banner')).toBeTruthy());
    expect(screen.queryByTestId('map-zones-error-banner')).toBeNull();
    expect(screen.getAllByText('Reintentar')).toHaveLength(1);

    // Tapping the single «Reintentar» button retries both the map style and zones.
    fireEvent.press(screen.getByTestId('map-style-retry-button'));

    await waitFor(() => expect(zoneCalls).toBe(2));
    expect(screen.queryByTestId('map-style-error-banner')).toBeNull();
    expect(screen.queryByTestId('map-zones-error-banner')).toBeNull();
    qc.clear();
  });

  it('keeps previous bounds while the next bbox request is pending so touched zones never flash as free', async () => {
    const boundsA: [number, number, number, number] = [-69.944, 18.46, -69.936, 18.468];
    const boundsB: [number, number, number, number] = [-69.924, 18.48, -69.916, 18.488];

    const cellsInA = toZonesGeoJson(
      { type: 'FeatureCollection', features: [] },
      { bounds: boundsA, resolution: 9 },
    ).features;
    const sampleFreeH3InA = cellsInA[0]!.properties.h3;

    const cellsInB = toZonesGeoJson(
      { type: 'FeatureCollection', features: [] },
      { bounds: boundsB, resolution: 9 },
    ).features;
    const ownedH3InB = cellsInB[0]!.properties.h3;

    let resolveSecond!: (value: ZoneFeatureCollection) => void;
    const secondResponse = new Promise<ZoneFeatureCollection>((resolve) => {
      resolveSecond = resolve;
    });

    let zoneCallCount = 0;
    jest.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/owned-zones') {
        return [];
      }
      if (path === '/api/v1/settings/public') {
        return { territory: { zoneResolution: 9 } };
      }
      zoneCallCount += 1;
      if (zoneCallCount === 1) {
        return { type: 'FeatureCollection', features: [] };
      }
      return secondResponse;
    });

    const { qc } = renderMapScreen();

    // 1. Load area A (200 OK)
    emitViewport(boundsA);
    await waitFor(() => expect(zoneCallCount).toBe(1));
    await waitFor(() => {
      const data = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
      expect(data?.features?.length).toBeGreaterThan(0);
    });

    // 2. Pan to area B and wait for the debounced second request to start (still pending!)
    emitViewport(boundsB);
    await waitFor(() => expect(zoneCallCount).toBe(2), { timeout: 2000 });

    // While area B is pending (isPlaceholderData === true), ownedH3InB MUST NOT be synthesized as `free`.
    const duringPending = capturedSources['terrun-zones-source']?.data as GeoJSON.FeatureCollection;
    expect(
      duringPending.features.find((f) => (f.properties as { h3: string }).h3 === ownedH3InB),
    ).toBeUndefined();

    // 3. Resolve area B with ownedH3InB as `owned_by_other` -> renders directly with its real status.
    await act(async () => {
      resolveSecond({
        type: 'FeatureCollection',
        features: [makeFeature(ownedH3InB, 'owned_by_other')],
      });
    });

    await waitFor(() => {
      const afterResolve = capturedSources['terrun-zones-source']
        ?.data as GeoJSON.FeatureCollection;
      const feature = afterResolve.features.find(
        (f) => (f.properties as { h3: string }).h3 === ownedH3InB,
      );
      expect((feature?.properties as { status: string } | undefined)?.status).toBe(
        'owned_by_other',
      );
      // Previously visited sector A cells remain cached so panning back has zero flash or blank patch.
      expect(
        afterResolve.features.some((f) => (f.properties as { h3: string }).h3 === sampleFreeH3InA),
      ).toBe(true);
    });

    qc.clear();
  });
});

describe('First appearance of the zones', () => {
  const bounds: [number, number, number, number] = [-69.95, 18.44, -69.88, 18.5];
  const isWholeStateShown = () =>
    JSON.stringify(capturedLayers['terrun-zones-outline-free']?.filter) ===
    JSON.stringify(['==', ['get', 'state'], 'free']);

  beforeEach(resetCaptures);

  it('goes in steps when the first zones arrive', () => {
    const { rerender } = render(<ZonesLayer collection={undefined} bounds={null} />);
    rerender(<ZonesLayer collection={SAMPLE_COLLECTION} bounds={bounds} />);
    expect(isWholeStateShown()).toBe(false);
  });

  it('shows every zone at once when the map is created again', () => {
    render(<ZonesLayer collection={SAMPLE_COLLECTION} bounds={bounds} />);
    expect(isWholeStateShown()).toBe(true);
  });
});
