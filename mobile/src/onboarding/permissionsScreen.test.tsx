import { act, fireEvent, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { queryClient } from '@/api';
import { t } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import VerifyEmailScreen from '../../app/(auth)/verify-email';
import WelcomeScreen from '../../app/(auth)/welcome';
import RootLayout from '../../app/_layout';
import OnboardingLayout from '../../app/onboarding/_layout';
import PermissionsOnboardingScreen from '../../app/onboarding/permissions';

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
}));

const mockOpenSettings = jest.fn(async () => undefined);

jest.mock('expo-linking', () => ({
  ...jest.requireActual<typeof import('expo-linking')>('expo-linking'),
  openSettings: () => mockOpenSettings(),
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
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text testID="map-destination">Mapa</Text>,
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

describe('P-06 PermissionsOnboardingScreen (CTZ-46, RF-06, D-53)', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    queryClient.clear();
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

  it('shows Diana approved Spanish prominent disclosure before any native OS permission request and omits non-functional notifications card', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    renderRouter(routes, { initialUrl: '/onboarding/permissions' });

    const disclosure = await screen.findByTestId('permissions-disclosure-text');
    expect(disclosure.props.children).toBe(t('onboarding.permissions.disclosureBody'));
    expect(await screen.findByTestId('permissions-status-undetermined')).toBeTruthy();
    expect(screen.queryByTestId('permissions-notifications-slot')).toBeNull();
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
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
    await screen.findByTestId('permissions-status-undetermined');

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
    await screen.findByTestId('permissions-status-undetermined');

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

  it('informs runner when device GPS services are off and allows opening settings or continuing', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    setPassiveLocationState(Location.PermissionStatus.GRANTED, false);

    const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });
    expect(await screen.findByTestId('permissions-status-services-disabled')).toBeTruthy();
    expect(screen.getByTestId('permissions-open-settings-button')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });

    await screen.findByTestId('map-destination');
    expect(view.getPathname()).toBe('/map');
  });

  it('catches native location request errors gracefully without locking the runner', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    mockedLocation.requestForegroundPermissionsAsync.mockRejectedValue(new Error('OS unavailable'));

    const view = renderRouter(routes, { initialUrl: '/onboarding/permissions' });
    await screen.findByTestId('permissions-status-undetermined');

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
    await screen.findByTestId('permissions-status-undetermined');
    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });
    await screen.findByTestId('profile-destination');
    expect(fromProfileView.getPathname()).toBe('/profile');
    fromProfileView.unmount();

    const untrustedView = renderRouter(routes, {
      initialUrl: '/onboarding/permissions?from=https://evil.example',
    });
    await screen.findByTestId('permissions-status-undetermined');
    await act(async () => {
      fireEvent.press(screen.getByTestId('permissions-skip-button'));
    });
    await screen.findByTestId('map-destination');
    expect(untrustedView.getPathname()).toBe('/map');
  });

  it('routes a newly verified runner from P-04 to P-06 on first completion', async () => {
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
      expect(view.getPathname()).toBe('/onboarding/permissions');
    });
  });
});
