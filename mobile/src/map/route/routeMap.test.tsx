import { act, render, screen } from '@testing-library/react-native';
import React from 'react';
import { TurboModuleRegistry } from 'react-native';

import type { ActivityRoute } from '@/api';
import { t } from '@/i18n';
import { MAP_STYLE_LOAD_TIMEOUT_MS } from '@/map/base';

import { RouteMap } from './RouteMap';
import { toRouteShape } from './routeGeometry';

type Props = Record<string, unknown> & { children?: React.ReactNode };
const mockProps: { map: Props; camera: Props; source: Props } = { map: {}, camera: {}, source: {} };

jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: (props: Props) => {
    mockProps.map = props;
    return props.children;
  },
  Camera: (props: Props) => {
    mockProps.camera = props;
    return null;
  },
  GeoJSONSource: (props: Props) => {
    mockProps.source = props;
    return props.children;
  },
  Layer: () => null,
}));

function route(coordinates: number[][] | null): ActivityRoute {
  return {
    type: 'Feature',
    geometry: coordinates ? { type: 'LineString', coordinates } : null,
    properties: { isTrimmed: false, trimM: 0 },
  } as ActivityRoute;
}

const RUN = route([
  [-69.94, 18.46],
  [-69.92, 18.47],
  [-69.93, 18.45],
]);

function nativeMap(isAvailable: boolean): void {
  jest
    .spyOn(TurboModuleRegistry, 'get')
    .mockImplementation(() => (isAvailable ? ({} as never) : null));
}

const emit = (event: string) => act(() => (mockProps.map[event] as () => void)());

describe('route shape (CTZ-35)', () => {
  it('frames every point of the route', () => {
    const bounds = toRouteShape(RUN)?.bounds ?? [];

    [-69.94, 18.45, -69.92, 18.47].forEach((side, i) => expect(bounds[i]).toBeCloseTo(side, 9));
  });

  it('keeps a minimum box for a route that does not move', () => {
    const [west = 0, south = 0, east = 0, north = 0] =
      toRouteShape(
        route([
          [-69.94, 18.46],
          [-69.94, 18.46],
        ]),
      )?.bounds ?? [];

    expect(east - west).toBeCloseTo(0.001);
    expect(north - south).toBeCloseTo(0.001);
  });

  it.each([
    ['no response', undefined],
    ['no geometry', route(null)],
    ['one point', route([[-69.94, 18.46]])],
    [
      'invalid points',
      route([
        [-69.94, 18.46],
        [500, 18.4],
      ]),
    ],
  ])('has no shape with %s', (_name, value) => {
    expect(toRouteShape(value)).toBeNull();
  });
});

describe('RouteMap (P-11, P-09, CTZ-35)', () => {
  beforeEach(() => jest.restoreAllMocks());
  afterEach(() => jest.useRealTimers());

  it('draws the whole route with its start and end, framed and without gestures', () => {
    nativeMap(true);
    render(<RouteMap route={RUN} />);

    const { features } = mockProps.source.data as GeoJSON.FeatureCollection;
    expect(features.map((f) => (f.geometry as GeoJSON.LineString).coordinates)).toEqual([
      RUN.geometry?.coordinates,
      [-69.94, 18.46],
      [-69.93, 18.45],
    ]);
    expect(mockProps.camera.initialViewState).toMatchObject({ bounds: toRouteShape(RUN)?.bounds });
    expect(mockProps.map).toMatchObject({ dragPan: false, touchZoom: false, attribution: true });
    expect(screen.getByLabelText(t('activities.detail.routeMapLabel'))).toBeTruthy();
  });

  it('covers the map until its style loads', () => {
    nativeMap(true);
    render(<RouteMap route={RUN} />);
    expect(screen.getByTestId('activity-route-map-loading')).toBeTruthy();

    emit('onDidFinishLoadingStyle');

    expect(screen.queryByTestId('activity-route-map-loading')).toBeNull();
  });

  it('says that the map did not load, also when MapLibre stays silent', () => {
    jest.useFakeTimers();
    nativeMap(true);
    render(<RouteMap route={RUN} />);

    act(() => jest.advanceTimersByTime(MAP_STYLE_LOAD_TIMEOUT_MS));
    expect(screen.getByText(t('map.errors.styleLoadFailed'))).toBeTruthy();

    emit('onDidFinishLoadingStyle');
    expect(screen.queryByText(t('map.errors.styleLoadFailed'))).toBeNull();
  });

  it('shows the number of points without the native map', () => {
    nativeMap(false);
    render(<RouteMap route={RUN} />);

    expect(screen.getByTestId('activity-route-summary')).toHaveTextContent(
      t('activities.detail.routeSummary', { points: 3 }),
    );
    expect(screen.queryByTestId('activity-route-map')).toBeNull();
  });
});
