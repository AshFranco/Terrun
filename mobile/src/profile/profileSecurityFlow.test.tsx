import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import * as apiModule from '@/api';
import {
  meQueryKey,
  mySummaryQueryKey,
  myTerritoryQueryKey,
  myXpQueryKey,
  queryClient,
  type MeResponse,
  type SummaryResponse,
  type TerritorySummaryResponse,
  type XpResponse,
} from '@/api';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import ProfileScreen from '../../app/(tabs)/profile';
import RootLayout from '../../app/_layout';
import ProfileStackLayout from '../../app/profile/_layout';
import ActivityHistoryScreen from '../../app/profile/activities';
import SettingsScreen from '../../app/settings';
import SettingsLayout from '../../app/settings/_layout';
import PreferencesScreen from '../../app/settings/preferences';
import EditProfileScreen from '../../app/settings/profile';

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

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: { manipulate: jest.fn() },
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn(),
}));

function makeSession(tag: string): AuthResponse {
  return {
    accessToken: `access-${tag}`,
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: `refresh-${tag}`,
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: `01937c6a-4444-7000-8000-${tag.padStart(12, '0').slice(0, 12)}`,
      email: `${tag}@terrun.test`,
      displayName: `Runner ${tag}`,
      handle: `${tag}.run`,
      isEmailVerified: true,
      role: 'runner',
    },
  };
}

function makeMePayload(handle: string, displayName: string): MeResponse {
  return {
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: `${handle}@terrun.test`,
      isEmailVerified: true,
      role: 'runner',
      createdAt: '2026-11-20T12:00:00Z',
    },
    profile: {
      displayName,
      handle,
      photoUrl: null,
      bio: `Bio de ${displayName}`,
      city: 'Santo Domingo',
      country: 'DO',
      birthDate: '2001-05-14',
      sex: 'male',
      weightKg: 70,
      heightCm: 175,
      isPrivate: false,
      updatedAt: '2026-12-02T12:00:00Z',
    },
    preferences: {
      units: 'metric',
      defaultVisibility: 'public',
      isAutoPauseEnabled: true,
      isVoiceCuesEnabled: false,
      voiceCueIntervalKm: 1,
      notifyZoneStolen: true,
      notifyKudos: true,
      notifyComments: true,
      notifyFollowers: true,
      notifyChallenges: true,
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
      lastActivityAt: '2026-12-01T11:00:00Z',
    },
  };
}

const SUMMARY_PAYLOAD: SummaryResponse = {
  period: 'week',
  current: {
    from: '2026-11-30T04:00:00Z',
    to: '2026-12-07T04:00:00Z',
    activities: 2,
    distanceM: 10000,
    movingTimeS: 3000,
    elevationGainM: 50,
    calories: 600,
    avgPaceSPerKm: 300,
  },
  previous: {
    from: '2026-11-23T04:00:00Z',
    to: '2026-11-30T04:00:00Z',
    activities: 1,
    distanceM: 5000,
    movingTimeS: 1500,
    elevationGainM: 20,
    calories: 300,
    avgPaceSPerKm: 300,
  },
};

const TERRITORY_PAYLOAD: TerritorySummaryResponse = {
  zonesConquered: 9,
  zonesInProgress: 2,
  zonesOwned: 3,
  zonesAtRisk: 0,
};

const XP_PAYLOAD: XpResponse = {
  totalXp: 350,
  level: 2,
  currentLevelXp: 100,
  nextLevelXp: 500,
  items: [],
  nextCursor: null,
};

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': () => <Text>Bienvenida</Text>,
  '(auth)/login': () => <Text>Login</Text>,
  '(auth)/register': () => <Text>Registro</Text>,
  '(auth)/verify-email': () => <Text>Verificar</Text>,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text>Mapa</Text>,
  '(tabs)/profile': ProfileScreen,
  'profile/_layout': ProfileStackLayout,
  'profile/activities': ActivityHistoryScreen,
  'settings/_layout': SettingsLayout,
  'settings/index': SettingsScreen,
  'settings/profile': EditProfileScreen,
  'settings/preferences': PreferencesScreen,
};

describe('P-15 & P-17 route protection, logout lifecycle & cross-account cache security', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('redirects unauthenticated deep links to /settings/profile to welcome without calling GET /me', async () => {
    const getSpy = jest.spyOn(apiModule.apiClient, 'get');

    const view = renderRouter(routes, { initialUrl: '/settings/profile' });

    await waitFor(() => {
      expect(view.getPathname()).toBe('/welcome');
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('redirects expired-session deep links to /settings/profile directly to login without calling GET /me', async () => {
    await act(async () => {
      await sessionStore.getState().clearSession('expired');
    });
    const getSpy = jest.spyOn(apiModule.apiClient, 'get');

    const view = renderRouter(routes, { initialUrl: '/settings/profile' });

    await waitFor(() => {
      expect(view.getPathname()).toBe('/login');
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('signs out cleanly from P-15 with an expired access token, revokes rotated refresh, fires zero post-logout /me queries, and lands on /welcome', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('stale'));
    });

    const revokedTokens: string[] = [];
    let logoutCompleted = false;
    const meCallsAfterLogout: string[] = [];

    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      const authHeader = headers.get('authorization') ?? '';

      if (logoutCompleted && url.includes('/api/v1/me')) {
        meCallsAfterLogout.push(url);
      }

      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(JSON.stringify(makeSession('rotated')), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/auth/logout')) {
        if (authHeader === 'Bearer access-stale') {
          return new Response(JSON.stringify({ status: 401, code: 'INVALID_TOKEN' }), {
            status: 401,
            headers: { 'content-type': 'application/problem+json' },
          });
        }
        const parsed = JSON.parse(String(init?.body)) as { refreshToken: string };
        revokedTokens.push(parsed.refreshToken);
        logoutCompleted = true;
        return new Response(null, { status: 204 });
      }

      if (url.endsWith('/api/v1/me')) {
        return new Response(JSON.stringify(makeMePayload('ana.run', 'Ana Corredora')), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/me/territory')) {
        return new Response(JSON.stringify(TERRITORY_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/me/xp')) {
        return new Response(JSON.stringify(XP_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/me/summary')) {
        return new Response(JSON.stringify(SUMMARY_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }

      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const view = renderRouter(routes, { initialUrl: '/profile' });

    await waitFor(() => {
      expect(screen.getByText(/^@ana\.run/)).toBeTruthy();
    });

    // Every tab loads its own data, so all of it is in the cache before signing out.
    fireEvent.press(screen.getByTestId('my-profile-tab-territory'));
    await waitFor(() => expect(queryClient.getQueryData(myTerritoryQueryKey)).toBeDefined());
    fireEvent.press(screen.getByTestId('my-profile-tab-progress'));
    await waitFor(() => expect(queryClient.getQueryData(myXpQueryKey(5))).toBeDefined());
    fireEvent.press(screen.getByTestId('my-profile-settings-button'));
    await screen.findByTestId('settings-logout-button');

    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-logout-button'));
    });

    await waitFor(() => {
      expect(view.getPathname()).toBe('/welcome');
    });

    expect(revokedTokens).toEqual(['refresh-rotated']);
    expect(meCallsAfterLogout).toEqual([]);
    expect(sessionStore.getState().status).toBe('unauthenticated');
    expect(sessionStore.getState().lastSignOutReason).toBe('manual');
    expect(queryClient.getQueryData(meQueryKey)).toBeUndefined();
    expect(queryClient.getQueryData(myTerritoryQueryKey)).toBeUndefined();
    expect(queryClient.getQueryData(mySummaryQueryKey('week'))).toBeUndefined();
    expect(queryClient.getQueryData(myXpQueryKey(5))).toBeUndefined();

    view.unmount();
  });

  it('prevents cross-account profile cache leakage and supports P-10, P-17 and P-30 routes', async () => {
    let activeRunner: 'ana' | 'bruno' = 'ana';

    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/me')) {
        const payload =
          activeRunner === 'ana'
            ? makeMePayload('ana.run', 'Ana Corredora')
            : makeMePayload('bruno.run', 'Bruno Corredor');
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/me/territory')) {
        return new Response(JSON.stringify(TERRITORY_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/me/xp')) {
        return new Response(JSON.stringify(XP_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(SUMMARY_PAYLOAD), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    await act(async () => {
      await sessionStore.getState().setSession(makeSession('ana'));
    });

    const view = renderRouter(routes, { initialUrl: '/profile' });

    await waitFor(() => {
      expect(screen.getByText(/^@ana\.run/)).toBeTruthy();
    });

    // Navigate to P-10 (/profile/activities), back to /profile, then P-30 (/settings/preferences), back to /profile
    fireEvent.press(screen.getByTestId('my-profile-history-button'));
    await waitFor(() => {
      expect(view.getPathname()).toBe('/profile/activities');
    });
    fireEvent.press(screen.getByTestId('history-back-button'));
    await waitFor(() => {
      expect(view.getPathname()).toBe('/profile');
    });

    fireEvent.press(screen.getByTestId('my-profile-settings-button'));
    fireEvent.press(await screen.findByTestId('settings-preferences-button'));
    await waitFor(() => {
      expect(view.getPathname()).toBe('/settings/preferences');
    });
    fireEvent.press(screen.getByTestId('preferences-back-button'));
    await waitFor(() => {
      expect(view.getPathname()).toBe('/settings');
    });

    // Runner A signs out -> Runner B signs in -> Runner A's @ana.run is never leaked
    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-logout-button'));
    });
    await waitFor(() => {
      expect(view.getPathname()).toBe('/welcome');
    });

    activeRunner = 'bruno';
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('bruno'));
    });
    view.unmount();

    const viewBruno = renderRouter(routes, { initialUrl: '/profile' });
    expect(screen.queryByText(/^@ana\.run/)).toBeNull();
    await waitFor(() => {
      expect(screen.getByText(/^@bruno\.run/)).toBeTruthy();
    });

    viewBruno.unmount();
  });
});
