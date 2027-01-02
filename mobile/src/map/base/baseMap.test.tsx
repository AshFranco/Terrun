import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { CameraRef, LngLat, MapRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import React from 'react';
import { Platform, Text, TurboModuleRegistry, View } from 'react-native';

import { darkColors, lightColors } from '@/theme';
import * as useThemeModule from '@/theme/useTheme';

import { BaseMap, type MapViewport } from './BaseMap';
import {
  DEFAULT_CITY_ZOOM,
  DEFAULT_DARK_MAP_STYLE_URL,
  DEFAULT_LIGHT_MAP_STYLE_URL,
  DEFAULT_MAP_CENTER,
  LAST_KNOWN_LOCATION_MAX_AGE_MS,
  USER_LOCATION_ZOOM,
  formatBboxParam,
  isNativeMapLibreAvailable,
  isValidCoordinate,
  hasTerrunMapStyle,
  MAP_LAYER_ANCHORS,
  resolveMapStyle,
  resolveMapStyleUrl,
} from './mapConfig';

const mockEaseTo = jest.fn();
const mockGetViewState = jest.fn();
const mockMapProps: { current: Record<string, unknown> | null } = { current: null };
const mockCameraProps: { current: Record<string, unknown> | null } = { current: null };
const mockPush = jest.fn();

jest.mock('expo-location', () => ({
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  Accuracy: { Balanced: 3, High: 4 },
  getForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  enableNetworkProviderAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
}));

jest.mock('expo-linking', () => ({
  openSettings: jest.fn(),
  sendIntent: jest.fn(),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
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
}));

jest.mock('@maplibre/maplibre-react-native', () => {
  const mockReact = jest.requireActual<typeof import('react')>('react');
  const rn = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    Map: (
      props: Record<string, unknown> & { children?: React.ReactNode; ref?: React.Ref<unknown> },
    ) => {
      mockMapProps.current = props;
      mockReact.useImperativeHandle(props.ref, () => ({ getViewState: mockGetViewState }));
      return mockReact.createElement(
        rn.View,
        { testID: 'fake-maplibre-map' },
        props.children as React.ReactNode,
      );
    },
    Camera: (props: Record<string, unknown> & { ref?: React.Ref<unknown> }) => {
      mockCameraProps.current = props;
      mockReact.useImperativeHandle(props.ref, () => ({ easeTo: mockEaseTo }));
      return null;
    },
    UserLocation: () => mockReact.createElement(rn.View, { testID: 'fake-user-location' }),
  };
});

const mockedLocation = jest.mocked(Location);
const originalTurboGet = TurboModuleRegistry.get.bind(TurboModuleRegistry);

function setPermission(
  status: Location.PermissionStatus,
  options: { servicesEnabled?: boolean; canAskAgain?: boolean } = {},
): void {
  mockedLocation.getForegroundPermissionsAsync.mockResolvedValue({
    status,
    canAskAgain: options.canAskAgain ?? true,
    granted: status === Location.PermissionStatus.GRANTED,
    expires: 'never',
  });
  mockedLocation.hasServicesEnabledAsync.mockResolvedValue(options.servicesEnabled ?? true);
}

function makePosition(longitude: number, latitude: number): Location.LocationObject {
  return {
    coords: {
      longitude,
      latitude,
      altitude: null,
      accuracy: 5,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: 1_700_000_000_000,
  };
}

function enableNativeMap(available: boolean): void {
  jest.spyOn(TurboModuleRegistry, 'get').mockImplementation((name: string) => {
    if (name === 'MLRNMapViewModule') {
      return available ? ({} as never) : null;
    }
    return originalTurboGet(name);
  });
}

function emitStyleLoaded(): void {
  const onDidFinishLoadingStyle = mockMapProps.current?.onDidFinishLoadingStyle as () => void;
  act(() => onDidFinishLoadingStyle());
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('mapConfig (CTZ-21, D-87)', () => {
  it('resolves OpenFreeMap dark and light styles without any API key', () => {
    expect(resolveMapStyleUrl('dark', undefined, undefined)).toBe(DEFAULT_DARK_MAP_STYLE_URL);
    expect(resolveMapStyleUrl('light', undefined, undefined)).toBe(DEFAULT_LIGHT_MAP_STYLE_URL);
    expect(DEFAULT_DARK_MAP_STYLE_URL).not.toMatch(/key=|apikey|token/i);
    expect(DEFAULT_LIGHT_MAP_STYLE_URL).not.toMatch(/key=|apikey|token/i);
  });

  it('accepts only https overrides and ignores blank or insecure values', () => {
    expect(resolveMapStyleUrl('dark', 'https://tiles.example.org/dark', undefined)).toBe(
      'https://tiles.example.org/dark',
    );
    expect(resolveMapStyleUrl('light', undefined, ' https://tiles.example.org/light ')).toBe(
      'https://tiles.example.org/light',
    );
    expect(resolveMapStyleUrl('dark', 'http://insecure.example.org/dark', undefined)).toBe(
      DEFAULT_DARK_MAP_STYLE_URL,
    );
    expect(resolveMapStyleUrl('light', undefined, '   ')).toBe(DEFAULT_LIGHT_MAP_STYLE_URL);
    expect(resolveMapStyleUrl('dark', 'javascript:alert(1)', undefined)).toBe(
      DEFAULT_DARK_MAP_STYLE_URL,
    );
  });

  it('validates WGS-84 coordinates and formats bbox params', () => {
    expect(isValidCoordinate(-69.93, 18.46)).toBe(true);
    expect(isValidCoordinate(Number.NaN, 18.46)).toBe(false);
    expect(isValidCoordinate(-69.93, 91)).toBe(false);
    expect(isValidCoordinate(181, 0)).toBe(false);
    expect(formatBboxParam([-69.952703, 18.446577, -69.923555, 18.483911])).toBe(
      '-69.952703,18.446577,-69.923555,18.483911',
    );
  });

  it('keeps the default center inside the 6 Distrito Nacional neighborhoods bbox', () => {
    const [lng, lat] = DEFAULT_MAP_CENTER;
    expect(lng).toBeGreaterThan(-69.952703);
    expect(lng).toBeLessThan(-69.923555);
    expect(lat).toBeGreaterThan(18.446577);
    expect(lat).toBeLessThan(18.483911);
  });

  it('reports native MapLibre availability from TurboModuleRegistry and never on web', () => {
    enableNativeMap(true);
    expect(isNativeMapLibreAvailable('android')).toBe(true);
    expect(isNativeMapLibreAvailable('web')).toBe(false);

    jest.restoreAllMocks();
    enableNativeMap(false);
    expect(isNativeMapLibreAvailable('android')).toBe(false);
  });
});

describe('BaseMap P-07 (CTZ-21, RF-19, D-87)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    mockMapProps.current = null;
    mockCameraProps.current = null;
    mockedLocation.getLastKnownPositionAsync.mockResolvedValue(null);
    mockedLocation.getCurrentPositionAsync.mockRejectedValue(new Error('no fix'));
    mockGetViewState.mockResolvedValue({
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_CITY_ZOOM,
      bearing: 0,
      pitch: 0,
      bounds: [-69.952703, 18.446577, -69.923555, 18.483911],
    });
    enableNativeMap(true);
  });

  it('renders a clean fallback in Expo Go without loading MapLibre or touching location', () => {
    enableNativeMap(false);
    setPermission(Location.PermissionStatus.GRANTED);

    render(<BaseMap />);

    expect(screen.getByTestId('map-unsupported-fallback')).toBeTruthy();
    expect(screen.getByText('Mapa disponible en la app instalada')).toBeTruthy();
    expect(mockMapProps.current).toBeNull();
    expect(screen.queryByTestId('map-recenter-button')).toBeNull();
    expect(mockedLocation.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('shows Santo Domingo with the dark style and offers P-06 when permission is not granted', async () => {
    setPermission(Location.PermissionStatus.UNDETERMINED);

    render(<BaseMap />);

    await waitFor(() => expect(screen.getByTestId('map-location-banner')).toBeTruthy());
    expect(mockMapProps.current?.mapStyle).toEqual(expect.objectContaining({ version: 8 }));
    expect(mockCameraProps.current?.initialViewState).toEqual({
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_CITY_ZOOM,
    });
    expect(screen.queryByTestId('fake-user-location')).toBeNull();
    expect(mockedLocation.getCurrentPositionAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('map-enable-location-button'));
    expect(mockPush).toHaveBeenCalledWith('/onboarding/permissions?from=map');
  });

  it('routes the recenter button to P-06 instead of prompting when permission is denied', async () => {
    setPermission(Location.PermissionStatus.DENIED, { canAskAgain: false });

    render(<BaseMap />);
    await waitFor(() => expect(screen.getByTestId('map-location-banner')).toBeTruthy());

    fireEvent.press(screen.getByTestId('map-recenter-button'));

    expect(mockPush).toHaveBeenCalledWith('/onboarding/permissions?from=map');
    expect(mockEaseTo).not.toHaveBeenCalled();
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('mounts a new map when the phone changes its scheme and keeps the view', async () => {
    const schemeSpy = jest
      .spyOn(useThemeModule, 'useTheme')
      .mockReturnValue({ scheme: 'dark', colors: darkColors });
    const view = render(<BaseMap />);
    await waitFor(() => expect(screen.getByTestId('map-location-banner')).toBeTruthy());
    emitStyleLoaded();
    expect(screen.queryByTestId('map-loading-backdrop')).toBeNull();
    const onRegionDidChange = mockMapProps.current?.onRegionDidChange as (event: unknown) => void;
    act(() =>
      onRegionDidChange({
        nativeEvent: {
          center: [-69.92, 18.47],
          zoom: 14.2,
          bearing: 0,
          pitch: 0,
          bounds: [-69.93, 18.46, -69.91, 18.48],
          userInteraction: true,
        },
      }),
    );

    schemeSpy.mockReturnValue({ scheme: 'light', colors: lightColors });
    view.rerender(<BaseMap />);

    expect(screen.getByTestId('map-loading-backdrop')).toBeTruthy();
    expect(mockCameraProps.current?.initialViewState).toEqual({
      center: [-69.92, 18.47],
      zoom: 14.2,
    });
    schemeSpy.mockRestore();
  });

  it.each(['dark', 'light'] as const)('uses the bundled Terrun style in %s mode', (scheme) => {
    const other = 'https://tiles.example.org/style';
    expect(hasTerrunMapStyle(scheme, undefined, undefined)).toBe(true);
    expect(hasTerrunMapStyle(scheme, other, undefined)).toBe(scheme === 'light');
    expect(hasTerrunMapStyle(scheme, undefined, other)).toBe(scheme === 'dark');

    // The zones are placed between these layers: renaming one in the style breaks the map.
    const layers = (resolveMapStyle(scheme) as { layers: { id: string }[] }).layers;
    const order = [
      MAP_LAYER_ANCHORS.zoneFills,
      MAP_LAYER_ANCHORS.zoneBorders,
      MAP_LAYER_ANCHORS.zonesFromAfar,
    ].map((id) => layers.findIndex((layer) => layer.id === id));
    expect(order[0]).toBeGreaterThan(-1);
    expect(order[1]).toBeGreaterThan(order[0]!);
    expect(order[2]).toBeGreaterThan(order[1]!);
  });

  it('shows the title only while there is no notice', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.9185, 18.4725));
    const view = render(<BaseMap title="Mapa" />);
    await waitFor(() => expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalled());
    expect(screen.getByText('Mapa')).toBeTruthy();

    view.rerender(<BaseMap title="Mapa" notices={<Text>aviso</Text>} />);
    expect(screen.queryByText('Mapa')).toBeNull();
    expect(screen.getByText('aviso')).toBeTruthy();
  });

  it('distinguishes disabled device location from missing app permission and triggers Android native dialog on tap without routing to P-06 or looping on dismissal', async () => {
    const previousOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      setPermission(Location.PermissionStatus.GRANTED, { servicesEnabled: false });

      render(<BaseMap />);
      emitStyleLoaded();

      await waitFor(() =>
        expect(screen.getByText('La ubicación del teléfono está desactivada')).toBeTruthy(),
      );
      expect(screen.getByText('Toca aquí para activarla.')).toBeTruthy();
      expect(screen.getByText('La ubicación del teléfono está desactivada')).toBeTruthy();
      expect(screen.getByTestId('fake-maplibre-map')).toBeTruthy();
      expect(mockedLocation.getCurrentPositionAsync).not.toHaveBeenCalled();
      expect(mockedLocation.enableNetworkProviderAsync).not.toHaveBeenCalled();

      // 1. User taps the warning banner and dismisses («No, gracias») -> does NOT loop or route to P-06.
      mockedLocation.enableNetworkProviderAsync.mockRejectedValueOnce(
        Object.assign(new Error('Location request failed due to unsatisfied device settings'), {
          code: 'ERR_LOCATION_SETTINGS_UNSATISFIED',
        }),
      );
      await act(async () => {
        fireEvent.press(screen.getByTestId('map-enable-location-button'));
      });

      expect(mockedLocation.enableNetworkProviderAsync).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
      expect(screen.getByText('La ubicación del teléfono está desactivada')).toBeTruthy();

      // 2. User taps the warning banner (or recenter) and accepts («Activar») -> enables & centers immediately!
      mockedLocation.enableNetworkProviderAsync.mockResolvedValueOnce(undefined);
      mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);
      mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.937, 18.467));

      await act(async () => {
        fireEvent.press(screen.getByTestId('map-enable-location-button'));
      });

      await waitFor(() =>
        expect(mockEaseTo).toHaveBeenCalledWith(
          expect.objectContaining({ center: [-69.937, 18.467], zoom: USER_LOCATION_ZOOM }),
        ),
      );
      expect(mockPush).not.toHaveBeenCalled();
      expect(screen.queryByTestId('map-location-banner')).toBeNull();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: previousOs, configurable: true });
    }
  });

  it('waits until onDidFinishLoadingStyle before centering when GPS resolves first', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.94, 18.47));

    render(<BaseMap />);

    await waitFor(() => expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalled());
    // Camera is not attached natively until the style loads (MLRNCamera.kt), so do not fire yet.
    expect(mockEaseTo).not.toHaveBeenCalled();

    emitStyleLoaded();

    await waitFor(() =>
      expect(mockEaseTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [-69.94, 18.47], zoom: USER_LOCATION_ZOOM }),
      ),
    );
    expect(mockEaseTo).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('fake-user-location')).toBeTruthy();
    expect(screen.queryByTestId('map-location-banner')).toBeNull();
  });

  it('passes maxAge for cached fixes and updates from a cached city to the fresh GPS position', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    const freshDeferred = createDeferred<Location.LocationObject>();
    mockedLocation.getLastKnownPositionAsync.mockResolvedValue(makePosition(-70.697, 19.451));
    mockedLocation.getCurrentPositionAsync.mockReturnValue(freshDeferred.promise);

    render(<BaseMap />);
    emitStyleLoaded();

    await waitFor(() =>
      expect(mockEaseTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [-70.697, 19.451], zoom: USER_LOCATION_ZOOM }),
      ),
    );
    expect(mockedLocation.getLastKnownPositionAsync).toHaveBeenCalledWith({
      maxAge: LAST_KNOWN_LOCATION_MAX_AGE_MS,
    });

    await act(async () => {
      freshDeferred.resolve(makePosition(-69.938, 18.465));
    });

    await waitFor(() => expect(mockEaseTo).toHaveBeenCalledTimes(2));
    expect(mockEaseTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: [-69.938, 18.465], zoom: USER_LOCATION_ZOOM }),
    );
  });

  it('does not override manual map panning when a fresh GPS fix arrives after a cached fix', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    const freshDeferred = createDeferred<Location.LocationObject>();
    mockedLocation.getLastKnownPositionAsync.mockResolvedValue(makePosition(-70.697, 19.451));
    mockedLocation.getCurrentPositionAsync.mockReturnValue(freshDeferred.promise);

    render(<BaseMap />);
    emitStyleLoaded();
    await waitFor(() => expect(mockEaseTo).toHaveBeenCalledTimes(1));

    const onRegionDidChange = mockMapProps.current?.onRegionDidChange as (event: unknown) => void;
    act(() => {
      onRegionDidChange({
        nativeEvent: {
          center: [-69.95, 18.45],
          zoom: 14,
          bearing: 0,
          pitch: 0,
          bounds: [-69.96, 18.44, -69.94, 18.46],
          animated: false,
          userInteraction: true,
        },
      });
    });

    await act(async () => {
      freshDeferred.resolve(makePosition(-69.938, 18.465));
    });

    expect(mockEaseTo).toHaveBeenCalledTimes(1);
  });

  it('recenters on the current GPS fix when the runner presses the button', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.94, 18.47));

    render(<BaseMap />);
    emitStyleLoaded();
    await waitFor(() => expect(mockEaseTo).toHaveBeenCalledTimes(1));

    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.93, 18.46));
    await act(async () => {
      fireEvent.press(screen.getByTestId('map-recenter-button'));
    });

    await waitFor(() => expect(mockEaseTo).toHaveBeenCalledTimes(2));
    expect(mockEaseTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: [-69.93, 18.46], zoom: USER_LOCATION_ZOOM }),
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('always disables Android Google Location Accuracy dialog on initial and manual lookups (DEF-002)', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.94, 18.47));

    render(<BaseMap />);
    await waitFor(() => expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalledTimes(1));
    expect(mockedLocation.getCurrentPositionAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({
        accuracy: Location.Accuracy.Balanced,
        mayShowUserSettingsDialog: false,
      }),
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('map-recenter-button'));
    });

    await waitFor(() => expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalledTimes(2));
    expect(mockedLocation.getCurrentPositionAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({
        accuracy: Location.Accuracy.Balanced,
        mayShowUserSettingsDialog: false,
      }),
    );
  });

  it('falls back to Accuracy.High without Google dialog when Accuracy.Balanced fails (DEF-004)', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockImplementation(async (options) => {
      if (options?.accuracy === Location.Accuracy.Balanced) {
        throw new Error('Google Location Accuracy disabled');
      }
      return makePosition(-69.939, 18.466);
    });

    render(<BaseMap />);
    emitStyleLoaded();

    await waitFor(() =>
      expect(mockEaseTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [-69.939, 18.466], zoom: USER_LOCATION_ZOOM }),
      ),
    );
    expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: false,
      }),
    );
  });

  it('shows the dark loading backdrop and offline retry banner if MapLibre never finishes loading the style and clears both on recovery (DEF-003)', async () => {
    setPermission(Location.PermissionStatus.UNDETERMINED);

    render(<BaseMap styleLoadTimeoutMs={30} />);

    // Dark-mode backdrop covers MapLibre's default beige OpenGL surface until the style loads.
    expect(screen.getByTestId('map-loading-backdrop')).toBeTruthy();

    await waitFor(() => expect(screen.getByTestId('map-style-error-banner')).toBeTruthy());
    expect(screen.getByTestId('map-style-retry-button')).toBeTruthy();

    // If network returns and MapLibre finishes loading the style, both backdrop and banner clear.
    emitStyleLoaded();
    await waitFor(() => expect(screen.queryByTestId('map-style-error-banner')).toBeNull());
    expect(screen.queryByTestId('map-loading-backdrop')).toBeNull();
  });

  it('does not show the retry banner when the style loads just before the time runs out', () => {
    setPermission(Location.PermissionStatus.UNDETERMINED);
    jest.useFakeTimers();
    try {
      render(<BaseMap styleLoadTimeoutMs={8_000} />);
      const onLoaded = mockMapProps.current?.onDidFinishLoadingStyle as () => void;
      // Both in the same batch: the timer runs before the loaded state is rendered.
      act(() => {
        onLoaded();
        jest.advanceTimersByTime(8_000);
      });

      expect(screen.queryByTestId('map-style-error-banner')).toBeNull();
      expect(screen.queryByTestId('map-loading-backdrop')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('re-enables the recenter button and shows an error when getCurrentPositionAsync times out', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockImplementation(
      () => new Promise<Location.LocationObject>(() => undefined),
    );

    render(<BaseMap locationTimeoutMs={25} />);
    await waitFor(() => expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalledTimes(2));

    fireEvent.press(screen.getByTestId('map-recenter-button'));

    await waitFor(() => expect(screen.getByTestId('map-location-error-banner')).toBeTruthy());
    expect(screen.getByTestId('map-recenter-button').props.accessibilityState?.disabled).toBe(
      false,
    );
    expect(mockEaseTo).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('map-location-error-dismiss'));
    expect(screen.queryByTestId('map-location-error-banner')).toBeNull();
  });

  it('unmounts UserLocation when the Map tab loses focus so GPS does not stay active', async () => {
    setPermission(Location.PermissionStatus.GRANTED);

    const { rerender } = render(<BaseMap isFocused />);
    await waitFor(() => expect(screen.getByTestId('fake-user-location')).toBeTruthy());

    rerender(<BaseMap isFocused={false} />);
    expect(screen.queryByTestId('fake-user-location')).toBeNull();
  });

  it('ignores invalid coordinates returned by the device', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(Number.NaN, 18.47));

    render(<BaseMap />);
    emitStyleLoaded();
    await waitFor(() => expect(mockedLocation.getCurrentPositionAsync).toHaveBeenCalled());

    expect(mockEaseTo).not.toHaveBeenCalled();
  });

  it('emits the visible bbox and renders child layers for CTZ-43 and CTZ-95', async () => {
    setPermission(Location.PermissionStatus.UNDETERMINED);
    const onViewportChange = jest.fn<void, [MapViewport]>();

    render(
      <BaseMap onViewportChange={onViewportChange} controls={<Text>controls-slot</Text>}>
        <View testID="zones-layer-slot" />
      </BaseMap>,
    );

    await waitFor(() => expect(screen.getByTestId('map-location-banner')).toBeTruthy());
    expect(screen.getByTestId('zones-layer-slot')).toBeTruthy();
    expect(screen.getByText('controls-slot')).toBeTruthy();

    const onRegionDidChange = mockMapProps.current?.onRegionDidChange as (event: unknown) => void;
    act(() => {
      onRegionDidChange({
        nativeEvent: {
          center: [-69.94, 18.47],
          zoom: 14,
          bearing: 0,
          pitch: 0,
          bounds: [-69.95, 18.46, -69.93, 18.48],
          animated: false,
          userInteraction: true,
        },
      });
    });

    expect(onViewportChange).toHaveBeenCalledWith(
      expect.objectContaining({
        zoom: 14,
        bboxParam: '-69.950000,18.460000,-69.930000,18.480000',
      }),
    );
  });

  it('shows a retry card when the style fails to load and recenters on the runner after retrying', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.94, 18.47));

    render(<BaseMap />);
    emitStyleLoaded();
    await waitFor(() => expect(mockEaseTo).toHaveBeenCalledTimes(1));

    const onFail = mockMapProps.current?.onDidFailLoadingMap as () => void;
    act(() => onFail());

    expect(screen.getByTestId('map-style-error-banner')).toBeTruthy();

    fireEvent.press(screen.getByTestId('map-style-retry-button'));
    expect(screen.queryByTestId('map-style-error-banner')).toBeNull();
    // Still waiting for the remounted style to load before recentering again.
    expect(mockEaseTo).toHaveBeenCalledTimes(1);

    emitStyleLoaded();

    await waitFor(() => expect(mockEaseTo).toHaveBeenCalledTimes(2));
    expect(mockEaseTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: [-69.94, 18.47], zoom: USER_LOCATION_ZOOM }),
    );
  });

  it('uses the light Terrun style when the active color scheme is light', async () => {
    jest.spyOn(useThemeModule, 'useTheme').mockReturnValue({
      scheme: 'light',
      colors: lightColors,
    });
    setPermission(Location.PermissionStatus.UNDETERMINED);

    render(<BaseMap />);
    await waitFor(() => expect(screen.getByTestId('map-location-banner')).toBeTruthy());

    expect(mockMapProps.current?.mapStyle).toBe(resolveMapStyle('light'));
  });

  it('forwards onUserLocationChange, onMapPress, mapRef, cameraRef, and initial viewport on style load', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.935, 18.466));

    const onUserLocationChange = jest.fn<void, [LngLat | null]>();
    const onMapPress = jest.fn<void, [LngLat]>();
    const onViewportChange = jest.fn<void, [MapViewport]>();
    const mapRef = React.createRef<MapRef>();
    const cameraRef = React.createRef<CameraRef>();

    render(
      <BaseMap
        mapRef={mapRef}
        cameraRef={cameraRef}
        onUserLocationChange={onUserLocationChange}
        onMapPress={onMapPress}
        onViewportChange={onViewportChange}
      />,
    );

    await waitFor(() => expect(onUserLocationChange).toHaveBeenLastCalledWith([-69.935, 18.466]));
    expect(mapRef.current).toBeTruthy();
    expect(cameraRef.current).toBeTruthy();

    const onPress = mockMapProps.current?.onPress as (event: unknown) => void;
    act(() => {
      onPress({ nativeEvent: { lngLat: [-69.938, 18.465], point: [100, 200] } });
    });
    expect(onMapPress).toHaveBeenCalledWith([-69.938, 18.465]);

    emitStyleLoaded();

    await waitFor(() =>
      expect(onViewportChange).toHaveBeenCalledWith(
        expect.objectContaining({
          zoom: DEFAULT_CITY_ZOOM,
          bboxParam: '-69.952703,18.446577,-69.923555,18.483911',
        }),
      ),
    );
  });

  it('emits onUserLocationChange only when coordinates actually change by value', async () => {
    setPermission(Location.PermissionStatus.GRANTED);
    mockedLocation.getLastKnownPositionAsync.mockResolvedValue(makePosition(-69.94, 18.47));
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.94, 18.47));

    const onUserLocationChange = jest.fn<void, [LngLat | null]>();

    render(<BaseMap onUserLocationChange={onUserLocationChange} />);

    await waitFor(() => expect(onUserLocationChange).toHaveBeenLastCalledWith([-69.94, 18.47]));
    const callsAfterInitial = onUserLocationChange.mock.calls.length;

    // Pressing recenter with the exact same coordinates must NOT emit a duplicate callback.
    await act(async () => {
      fireEvent.press(screen.getByTestId('map-recenter-button'));
    });
    expect(onUserLocationChange).toHaveBeenCalledTimes(callsAfterInitial);

    // Moving to a new coordinate emits exactly once more.
    mockedLocation.getLastKnownPositionAsync.mockResolvedValue(null);
    mockedLocation.getCurrentPositionAsync.mockResolvedValue(makePosition(-69.931, 18.462));
    await act(async () => {
      fireEvent.press(screen.getByTestId('map-recenter-button'));
    });

    await waitFor(() => expect(onUserLocationChange).toHaveBeenCalledTimes(callsAfterInitial + 1));
    expect(onUserLocationChange).toHaveBeenLastCalledWith([-69.931, 18.462]);
  });
});
