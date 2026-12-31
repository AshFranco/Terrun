import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { apiClient, meQueryKey, queryClient, type MeResponse } from '@/api';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import SettingsLayout from '../../app/settings/_layout';
import PreferencesScreen from '../../app/settings/preferences';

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

function makeSession(tag: string): AuthResponse {
  return {
    accessToken: `access-${tag}`,
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: `refresh-${tag}`,
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: `${tag}@terrun.test`,
      displayName: `Runner ${tag}`,
      handle: `${tag}.run`,
      isEmailVerified: true,
      role: 'runner',
    },
  };
}

function makeMe(overrides: Partial<MeResponse['preferences']> = {}): MeResponse {
  return {
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: 'rowlis@terrun.test',
      isEmailVerified: true,
      role: 'runner',
      createdAt: '2026-11-20T12:00:00Z',
    },
    profile: {
      displayName: 'Rowlis',
      handle: 'rowlis.run',
      photoUrl: null,
      bio: null,
      city: 'Santo Domingo',
      country: 'DO',
      birthDate: '2000-01-01',
      sex: 'male',
      weightKg: 70,
      heightCm: 175,
      isPrivate: false,
      updatedAt: '2026-12-02T12:00:00Z',
    },
    preferences: {
      units: 'metric',
      defaultVisibility: 'followers',
      isAutoPauseEnabled: true,
      isVoiceCuesEnabled: true,
      voiceCueIntervalKm: 1,
      notifyZoneStolen: true,
      notifyKudos: true,
      notifyComments: true,
      notifyFollowers: true,
      notifyChallenges: true,
      ...overrides,
    },
    stats: {
      totalDistanceM: 25000,
      totalTimeS: 7500,
      totalActivities: 5,
      zonesConquered: 9,
      zonesOwned: 3,
      totalSteals: 1,
      totalXp: 850,
      level: 3,
      currentStreakWeeks: 2,
      longestStreakWeeks: 4,
      lastActivityAt: '2026-12-14T11:00:00Z',
    },
  };
}

function renderPreferencesApp(initialUrl: string) {
  return renderRouter(
    {
      _layout: RootLayout,
      index: () => <Text testID="index-screen">Index</Text>,
      '(auth)/_layout': AuthLayout,
      '(auth)/welcome': () => <Text testID="welcome-screen">Bienvenida</Text>,
      '(auth)/login': () => <Text testID="login-screen">Login</Text>,
      '(auth)/register': () => <Text testID="register-screen">Registro</Text>,
      '(auth)/forgot-password': () => <Text testID="forgot-screen">Forgot</Text>,
      '(auth)/verify-email': () => <Text testID="verify-email-screen">Verify</Text>,
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/map': () => <Text testID="map-screen">Mapa</Text>,
      '(tabs)/profile': () => <Text testID="profile-screen">Perfil</Text>,
      'settings/_layout': SettingsLayout,
      'settings/profile': () => <Text testID="edit-profile-screen">Editar</Text>,
      'settings/preferences': PreferencesScreen,
    },
    { initialUrl },
  );
}

describe('P-30 preferences screen security and router flows (CTZ-78)', () => {
  let getSpy: jest.SpyInstance;
  let putSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
    getSpy = jest.spyOn(apiClient, 'get');
    putSpy = jest.spyOn(apiClient, 'put');
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('redirects unauthenticated deep link /settings/preferences to /welcome with zero API calls', async () => {
    const view = renderPreferencesApp('/settings/preferences');

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    expect(putSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('redirects expired session deep link /settings/preferences to /login with zero API calls', async () => {
    await act(async () => {
      await sessionStore.getState().clearSession('expired');
    });

    const view = renderPreferencesApp('/settings/preferences');

    await waitFor(() => {
      expect(screen.getByTestId('login-screen')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('loads preferences, updates flags via PUT /me/preferences, refreshes me cache, and clears on logout', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    const initial = makeMe({
      isVoiceCuesEnabled: true,
      voiceCueIntervalKm: 2,
      notifyZoneStolen: false,
      notifyKudos: false,
      notifyComments: true,
      notifyFollowers: false,
      notifyChallenges: false,
    });
    const updated = makeMe({
      defaultVisibility: 'private',
      isAutoPauseEnabled: false,
      isVoiceCuesEnabled: false,
      voiceCueIntervalKm: 2,
      notifyZoneStolen: false,
      notifyKudos: false,
      notifyComments: true,
      notifyFollowers: false,
      notifyChallenges: false,
    });

    getSpy.mockResolvedValueOnce(initial);
    putSpy.mockResolvedValueOnce(updated);

    const view = renderPreferencesApp('/settings/preferences');

    await waitFor(() => {
      expect(screen.getByTestId('preferences-save-button')).toBeDisabled();
    });

    // Product decisions on #200 + D-95: Imperial, the cue interval and the entire Notifications section stay hidden,
    // and visible copy contains zero mentions of notifications
    expect(screen.getByTestId('preferences-unit-metric')).toBeTruthy();
    expect(screen.queryByTestId('preferences-unit-imperial')).toBeNull();
    expect(screen.getByTestId('preferences-switch-voice-cues')).toBeTruthy();
    expect(screen.queryByTestId('preferences-voice-interval-block')).toBeNull();
    expect(screen.queryByTestId('preferences-switch-notify-zone-stolen')).toBeNull();
    expect(screen.queryByTestId('preferences-switch-notify-challenges')).toBeNull();
    expect(screen.queryByTestId('preferences-switch-notify-kudos')).toBeNull();
    expect(screen.queryByTestId('preferences-switch-notify-comments')).toBeNull();
    expect(screen.queryByTestId('preferences-switch-notify-followers')).toBeNull();
    expect(screen.queryByText(/notificaciones/i)).toBeNull();

    fireEvent.press(screen.getByTestId('preferences-visibility-private'));
    fireEvent(screen.getByTestId('preferences-switch-auto-pause'), 'valueChange', false);
    fireEvent(screen.getByTestId('preferences-switch-voice-cues'), 'valueChange', false);

    expect(screen.getByTestId('preferences-save-button')).not.toBeDisabled();

    fireEvent.press(screen.getByTestId('preferences-save-button'));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/api/v1/me/preferences', updated.preferences);
      expect(screen.getByTestId('preferences-saved-banner')).toBeTruthy();
      expect(screen.getByTestId('preferences-save-button')).toBeDisabled();
    });

    expect(queryClient.getQueryData<MeResponse>(meQueryKey)?.preferences).toEqual(
      updated.preferences,
    );

    const callsBeforeLogout = getSpy.mock.calls.length + putSpy.mock.calls.length;
    await act(async () => {
      await sessionStore.getState().clearSession('manual');
      queryClient.clear();
    });

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(queryClient.getQueryData(meQueryKey)).toBeUndefined();
    expect(getSpy.mock.calls.length + putSpy.mock.calls.length).toBe(callsBeforeLogout);
    view.unmount();
  });

  it('hides raw backend error details on save failure and preserves unsaved edits for retry', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    const initial = makeMe();
    const updated = makeMe({ isAutoPauseEnabled: false });

    getSpy.mockResolvedValueOnce(initial);
    putSpy
      .mockRejectedValueOnce(new Error('DB_SECRET_CONNECTION_EXPOSED'))
      .mockResolvedValueOnce(updated);

    const view = renderPreferencesApp('/settings/preferences');

    await waitFor(() => {
      expect(screen.getByTestId('preferences-switch-auto-pause')).toBeTruthy();
    });

    fireEvent(screen.getByTestId('preferences-switch-auto-pause'), 'valueChange', false);

    fireEvent.press(screen.getByTestId('preferences-save-button'));

    await waitFor(() => {
      expect(screen.getByTestId('preferences-submit-error')).toBeTruthy();
    });
    expect(screen.queryByText(/DB_SECRET_CONNECTION_EXPOSED/i)).toBeNull();
    // Unsaved edit stays enabled so the runner can retry without losing changes.
    expect(screen.getByTestId('preferences-save-button')).not.toBeDisabled();

    fireEvent.press(screen.getByTestId('preferences-save-button'));

    await waitFor(() => {
      expect(screen.getByTestId('preferences-saved-banner')).toBeTruthy();
    });

    view.unmount();
  });
});
