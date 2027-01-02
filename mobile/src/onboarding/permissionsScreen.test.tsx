import { act, fireEvent, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Slot, useRouter, type Href } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Platform, Pressable, Text } from 'react-native';

import { apiClient, publicSettingsQueryKey, queryClient, type PublicSettings } from '@/api';
import { t } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import VerifyEmailScreen from '../../app/(auth)/verify-email';
import WelcomeScreen from '../../app/(auth)/welcome';
import RootLayout from '../../app/_layout';
import OnboardingLayout from '../../app/onboarding/_layout';
import PermissionsOnboardingScreen from '../../app/onboarding/permissions';
import CompleteProfileScreen from '../../app/onboarding/profile';

const mockSecureStoreMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
}));

jest.mock('expo-location', () => ({
  PermissionStatus: {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  },
  getForegroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  enableNetworkProviderAsync: jest.fn(),
}));

const mockOpenSettings = jest.fn(async () => undefined);
const mockSendIntent = jest.fn<Promise<void>, [string]>(async () => undefined);

jest.mock('expo-linking', () => ({
  ...jest.requireActual<typeof import('expo-linking')>('expo-linking'),
  openSettings: () => mockOpenSettings(),
  sendIntent: (action: string) => mockSendIntent(action),
}));

const mockedLocation = jest.mocked(Location);

function makeSession(isEmailVerified: boolean): AuthResponse {
  return {
    accessToken: 'access-p06',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'refresh-p06',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: '01937c6a-5555-7000-8000-000000000006',
      email: 'corredor@terrun.test',
      displayName: 'Corredor',
      handle: 'corredor',
      isEmailVerified,
      role: 'runner',
    },
  };
}

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': WelcomeScreen,
  '(auth)/login': () => <Text>Login</Text>,
  '(auth)/register': () => <Text>Register</Text>,
  '(auth)/forgot-password': () => <Text>Forgot</Text>,
  '(auth)/verify-email': VerifyEmailScreen,
  'onboarding/_layout': OnboardingLayout,
  'onboarding/permissions': PermissionsOnboardingScreen,
  'onboarding/profile': CompleteProfileScreen,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text testID="map-destination">Mapa</Text>,
  '(tabs)/record': () => <Text testID="record-destination">Grabar</Text>,
  '(tabs)/profile': () => <Text testID="profile-destination">Perfil</Text>,
};

function setPassiveLocationState(
  foreground: Location.PermissionStatus,
  servicesEnabled = true,
  canAskAgain = true,
): void {
  mockedLocation.getForegroundPermissionsAsync.mockResolvedValue({
    status: foreground,
    canAskAgain,
    granted: foreground === Location.PermissionStatus.GRANTED,
    expires: 'never',
  });
  mockedLocation.hasServicesEnabledAsync.mockResolvedValue(servicesEnabled);
}

function makePublicSettings(routeTrimM = 200): PublicSettings {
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
    privacy: { routeTrimM },
  };
}

const EXPECTED_LEGAL_DISCLOSURE_200M =
  'Terrun recopila tu ubicación para grabar el recorrido de tus carreras y calcular las zonas que conquistas, incluso cuando no estás usando la app: minimizada o con la pantalla bloqueada. Solo lo hace mientras tienes una actividad en curso y, si permites las notificaciones, lo verás en una notificación fija. Con la app abierta, también la usamos para centrar el mapa donde estás. Si cierras la app sin terminar la carrera, puede seguir grabando o interrumpirse. Vuelve a abrir Terrun para continuarla o terminarla. Nadie ve tu posición en vivo, y al compartir una ruta recortamos los primeros y los últimos 200 m.';

describe('P-06 PermissionsOnboardingScreen (CTZ-46, RF-06, D-53)', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    queryClient.clear();
    queryClient.setQueryData(publicSettingsQueryKey, makePublicSettings(200));
    mockSecureStoreMemory.clear();
    setPassiveLocationState(Location.PermissionStatus.UNDETERMINED);
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('redirects unauthenticated users away from /onboarding/permissions with zero OS location calls', async () => {
    const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });

    await screen.findByTestId('welcome-register-button');
    expect(view.getPathname()).toBe('/welcome');
    expect(mockedLocation.getForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('shows Diana approved Spanish prominent disclosure matching legal/README.md §3.2 using /settings/public privacy.routeTrimM', async () => {
    queryClient.clear();
    const getSpy = jest
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce(makePublicSettings(200))
      .mockResolvedValueOnce(makePublicSettings(350));

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    const firstView = renderRouter(routes, { initialUrl: '/onboarding/permissions' });

    await waitFor(() => {
      expect(screen.getByTestId('permissions-disclosure-text').props.children).toBe(
        EXPECTED_LEGAL_DISCLOSURE_200M,
      );
    });
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/settings/public',
      expect.objectContaining({ auth: false }),
    );
    expect(await screen.findByText('Permitir ubicación')).toBeTruthy();
    expect(screen.queryByTestId('permissions-notifications-slot')).toBeNull();
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    firstView.unmount();

    // Verify dynamic server parameter (not hardcoded to 200)
    queryClient.clear();
    const secondView = renderRouter(routes, { initialUrl: '/onboarding/permissions' });

    await waitFor(() => {
      expect(screen.getByTestId('permissions-disclosure-text').props.children).toContain('350 m.');
    });
    secondView.unmount();
  });

  it('falls back cleanly without hardcoded trim meters when /settings/public is unavailable and uses Reintentar on retriable denial', async () => {
    queryClient.clear();
    jest.spyOn(apiClient, 'get').mockRejectedValue(new Error('offline'));
    setPassiveLocationState(Location.PermissionStatus.DENIED, true, true);

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    renderRouter(routes, { initialUrl: '/onboarding/permissions' });

    const disclosure = await screen.findByTestId('permissions-disclosure-text');
    expect(disclosure.props.children).toBe(t('onboarding.permissions.disclosureBodyNoTrim'));
    expect(disclosure.props.children).not.toContain('{{trimM}}');
    expect(disclosure.props.children).not.toContain('200');
    expect(await screen.findByText('Reintentar')).toBeTruthy();
    // The phone would ask again, so the disclosure stays on screen next to the status.
    expect(screen.getByTestId('permissions-status-denied')).toBeTruthy();
    expect(screen.getByTestId('permissions-disclosure-text')).toBeTruthy();
  });

  it('reaches granted and navigates to /(tabs)/map even when getBackgroundPermissionsAsync throws NoPermissionInManifestException (D-53)', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    mockedLocation.getBackgroundPermissionsAsync.mockRejectedValue(
      new Error('NoPermissionInManifestException: ACCESS_BACKGROUND_LOCATION is not in manifest'),
    );
    mockedLocation.requestBackgroundPermissionsAsync.mockRejectedValue(
      new Error('NoPermissionInManifestException: ACCESS_BACKGROUND_LOCATION is not in manifest'),
    );
    mockedLocation.requestForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.GRANTED,
      canAskAgain: true,
      granted: true,
      expires: 'never',
    });

    const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });
    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-allow-button'));
    });

    await screen.findByTestId('map-destination');
    expect(view.getPathname()).toBe('/map');
    expect(mockSecureStoreMemory.get('terrun.permissions_onboarding_v1')).toBe('1');
    expect(mockedLocation.getBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('shows granted state cleanly when opened from profile while foreground permission and GPS are already active', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    mockedLocation.getBackgroundPermissionsAsync.mockRejectedValue(
      new Error('NoPermissionInManifestException: ACCESS_BACKGROUND_LOCATION is not in manifest'),
    );
    setPassiveLocationState(Location.PermissionStatus.GRANTED, true);

    renderRouter(routes, { initialUrl: '/onboarding/permissions?from=profile' });

    expect(await screen.findByTestId('permissions-status-granted')).toBeTruthy();
    expect(screen.getByTestId('permissions-continue-button')).toBeTruthy();
  });

  it('does not crash when permission is denied, explains GPS impact, opens settings and allows continuing', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    mockedLocation.requestForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.DENIED,
      canAskAgain: false,
      granted: false,
      expires: 'never',
    });

    const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });
    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-allow-button'));
    });

    expect(await screen.findByTestId('permissions-status-denied')).toBeTruthy();
    const openSettingsButton = screen.getByTestId('permissions-open-settings-button');
    await act(async () => {
      fireEvent.press(openSettingsButton);
    });
    expect(mockOpenSettings).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });

    await screen.findByTestId('map-destination');
    expect(view.getPathname()).toBe('/map');
  });

  it('informs runner when device GPS services are off, triggers Android native dialog from P-06 button, and navigates to map once enabled', async () => {
    const previousOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      await act(async () => {
        await sessionStore.getState().setSession(makeSession(true));
      });

      setPassiveLocationState(Location.PermissionStatus.GRANTED, false);

      const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });
      expect(await screen.findByTestId('permissions-status-services-disabled')).toBeTruthy();
      expect(screen.getByText('Activar ubicación del teléfono')).toBeTruthy();

      // 1. Runner taps «Activar ubicación del teléfono» and dismisses («No, gracias») -> stays on P-06 cleanly
      mockedLocation.enableNetworkProviderAsync.mockRejectedValueOnce(
        Object.assign(new Error('Location request failed due to unsatisfied device settings'), {
          code: 'ERR_LOCATION_SETTINGS_UNSATISFIED',
        }),
      );
      await act(async () => {
        fireEvent.press(screen.getByTestId('permissions-open-settings-button'));
      });
      expect(mockedLocation.enableNetworkProviderAsync).toHaveBeenCalledTimes(1);
      expect(mockOpenSettings).not.toHaveBeenCalled();
      expect(mockSendIntent).not.toHaveBeenCalled();
      expect(screen.queryByTestId('permissions-banner')).toBeNull();
      expect(screen.getByTestId('permissions-status-services-disabled')).toBeTruthy();

      // 2. If native dialog and settings fallbacks both fail -> shows openSettingsFailed error banner
      mockedLocation.enableNetworkProviderAsync.mockRejectedValueOnce(
        new Error('Play Services unavailable'),
      );
      mockSendIntent.mockRejectedValueOnce(new Error('restricted OEM'));
      mockOpenSettings.mockRejectedValueOnce(new Error('settings unavailable'));
      await act(async () => {
        fireEvent.press(screen.getByTestId('permissions-open-settings-button'));
      });
      expect(await screen.findByTestId('permissions-banner')).toBeTruthy();

      // 3. Runner taps «Activar ubicación del teléfono» and accepts («Activar») -> reaches granted & navigates to /map
      mockedLocation.enableNetworkProviderAsync.mockResolvedValueOnce(undefined);
      mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);
      await act(async () => {
        fireEvent.press(screen.getByTestId('permissions-open-settings-button'));
      });

      await screen.findByTestId('map-destination');
      expect(view.getPathname()).toBe('/map');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: previousOs, configurable: true });
    }
  });

  it('catches native location request errors gracefully without locking the runner', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    mockedLocation.requestForegroundPermissionsAsync.mockRejectedValue(new Error('OS unavailable'));

    const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });
    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-allow-button'));
    });

    expect(await screen.findByTestId('permissions-banner')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });

    await screen.findByTestId('map-destination');
    expect(view.getPathname()).toBe('/map');
  });

  it('returns to /(tabs)/profile only when from=profile and ignores untrusted from parameters', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    const fromProfileView = renderRouter(routes, {
      initialUrl: '/onboarding/permissions?from=profile',
    });
    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });
    await screen.findByTestId('profile-destination');
    expect(fromProfileView.getPathname()).toBe('/profile');
    fromProfileView.unmount();

    const untrustedView = renderRouter(routes, {
      initialUrl: '/onboarding/permissions?from=https://evil.example',
    });
    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });
    await screen.findByTestId('map-destination');
    expect(untrustedView.getPathname()).toBe('/map');
    untrustedView.unmount();
  });

  it('returns via router.back() when opened from the map tab with ?from=map without remounting tabs', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    let mapMountCount = 0;

    function MapLauncher(): React.JSX.Element {
      const router = useRouter();
      React.useEffect(() => {
        mapMountCount += 1;
      }, []);

      return (
        <Pressable
          testID="map-open-permissions"
          onPress={() => router.push('/onboarding/permissions?from=map' as Href)}
        >
          <Text testID="map-destination">Mapa</Text>
        </Pressable>
      );
    }

    const view = renderRouter(
      {
        ...routes,
        '(tabs)/map': MapLauncher,
      },
      { initialUrl: '/(tabs)/map' },
    );

    const openBtn = await screen.findByTestId('map-open-permissions');
    expect(mapMountCount).toBe(1);

    await act(async () => {
      fireEvent.press(openBtn);
    });

    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });

    await screen.findByTestId('map-destination');
    expect(view.getPathname()).toBe('/map');
    // router.back() pops P-06 cleanly instead of stacking/remounting /(tabs)/map via router.replace.
    expect(mapMountCount).toBe(1);
  });

  it('returns via router.back() when opened from the record tab with ?from=record without remounting tabs', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    let recordMountCount = 0;

    function RecordLauncher(): React.JSX.Element {
      const router = useRouter();
      React.useEffect(() => {
        recordMountCount += 1;
      }, []);

      return (
        <Pressable
          testID="record-open-permissions"
          onPress={() => router.push('/onboarding/permissions?from=record' as Href)}
        >
          <Text testID="record-destination">Grabar</Text>
        </Pressable>
      );
    }

    const view = renderRouter(
      {
        ...routes,
        '(tabs)/record': RecordLauncher,
      },
      { initialUrl: '/(tabs)/record' },
    );

    const openBtn = await screen.findByTestId('record-open-permissions');
    expect(recordMountCount).toBe(1);

    await act(async () => {
      fireEvent.press(openBtn);
    });

    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });

    await screen.findByTestId('record-destination');
    expect(view.getPathname()).toBe('/record');
    expect(recordMountCount).toBe(1);
    view.unmount();

    // Direct entry with ?from=record (no history) falls back cleanly to /(tabs)/record.
    const directView = renderRouter(routes, {
      initialUrl: '/onboarding/permissions?from=record',
    });
    await screen.findByText('Permitir ubicación');
    await waitFor(() =>
      expect(screen.getByTestId('permissions-allow-button').props.accessibilityState.disabled).toBe(
        false,
      ),
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });
    await screen.findByTestId('record-destination');
    expect(directView.getPathname()).toBe('/record');
    directView.unmount();
  });

  it('routes a newly verified runner from P-04 to the profile step and then to P-06', async () => {
    global.fetch = jest.fn(async () => new Response(null, { status: 204 })) as typeof fetch;

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(false));
    });

    const view = renderRouter(routes, { initialUrl: '/verify-email' });
    fireEvent.changeText(await screen.findByTestId('verify-email-code-input'), '123456');

    await act(async () => {
      fireEvent.press(screen.getByTestId('verify-email-submit-button'));
    });

    await waitFor(() => {
      expect(view.getPathname()).toBe('/onboarding/profile');
    });
    fireEvent.press(screen.getByTestId('complete-profile-skip-button'));
    await waitFor(() => {
      expect(view.getPathname()).toBe('/onboarding/permissions');
    });
  });
});
