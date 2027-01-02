import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import * as apiModule from '@/api';
import {
  createAppQueryClient,
  type MeResponse,
  type SummaryPeriod,
  type SummaryResponse,
  type TerritorySummaryResponse,
  type XpResponse,
} from '@/api';
import { es } from '@/i18n';
import { sessionStore } from '@/state';

import ProfileScreen from '../../app/(tabs)/profile';
import SettingsScreen from '../../app/settings';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    navigate: mockNavigate,
    canGoBack: () => false,
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

function makeMeFixture(options?: {
  isEmailVerified?: boolean;
  totalActivities?: number;
}): MeResponse {
  const totalActivities = options?.totalActivities ?? 8;
  return {
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: 'corredor@terrun.test',
      isEmailVerified: options?.isEmailVerified ?? true,
      role: 'runner',
      createdAt: '2026-11-20T12:00:00Z',
    },
    profile: {
      displayName: 'Rowlis Trinidad',
      handle: 'rowlis.run',
      photoUrl: null,
      bio: 'Sumando hexágonos en Naco y Piantini',
      city: 'Santo Domingo',
      country: 'DO',
      birthDate: '2001-05-14',
      sex: 'male',
      weightKg: 70.5,
      heightCm: 175,
      isPrivate: true,
      updatedAt: '2026-11-30T12:00:00Z',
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
      totalDistanceM: totalActivities === 0 ? 0 : 42195,
      totalTimeS: totalActivities === 0 ? 0 : 12600,
      totalActivities,
      zonesConquered: 14,
      zonesOwned: 5,
      totalSteals: 2,
      totalXp: 1450,
      level: 4,
      currentStreakWeeks: 3,
      longestStreakWeeks: 5,
      lastActivityAt: totalActivities === 0 ? null : '2026-11-29T11:00:00Z',
    },
  };
}

function makeSummaryFixture(period: SummaryPeriod, empty: boolean = false): SummaryResponse {
  if (empty) {
    return {
      period,
      current: {
        from: '2026-11-23T04:00:00Z',
        to: '2026-11-30T04:00:00Z',
        activities: 0,
        distanceM: 0,
        movingTimeS: 0,
        elevationGainM: 0,
        calories: 0,
        avgPaceSPerKm: null,
      },
      previous: {
        from: '2026-11-16T04:00:00Z',
        to: '2026-11-23T04:00:00Z',
        activities: 0,
        distanceM: 0,
        movingTimeS: 0,
        elevationGainM: 0,
        calories: 0,
        avgPaceSPerKm: null,
      },
    };
  }

  const multiplier = period === 'week' ? 1 : period === 'month' ? 4 : 20;
  return {
    period,
    current: {
      from: '2026-11-23T04:00:00Z',
      to: '2026-11-30T04:00:00Z',
      activities: 3 * multiplier,
      distanceM: 15000 * multiplier,
      movingTimeS: 4500 * multiplier,
      elevationGainM: 90 * multiplier,
      calories: 950 * multiplier,
      avgPaceSPerKm: 300,
    },
    previous: {
      from: '2026-11-16T04:00:00Z',
      to: '2026-11-23T04:00:00Z',
      activities: 2 * multiplier,
      distanceM: 10000 * multiplier,
      movingTimeS: 3100 * multiplier,
      elevationGainM: 60 * multiplier,
      calories: 640 * multiplier,
      avgPaceSPerKm: 310,
    },
  };
}

const TERRITORY_FIXTURE: TerritorySummaryResponse = {
  zonesConquered: 14,
  zonesInProgress: 3,
  zonesOwned: 5,
  zonesAtRisk: 1,
};

const XP_FIXTURE: XpResponse = {
  totalXp: 1450,
  level: 4,
  currentLevelXp: 1200,
  nextLevelXp: 1700,
  items: [
    {
      reason: 'conquest',
      amount: 50,
      activityId: '01937c6a-1111-7000-8000-000000000001',
      createdAt: '2026-11-29T11:05:00Z',
    },
    {
      reason: 'adjustment',
      amount: -50,
      activityId: null,
      createdAt: '2026-11-28T09:00:00Z',
    },
  ],
  nextCursor: null,
};

function renderProfileScreen() {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ProfileScreen />
    </QueryClientProvider>,
  );
}

describe('CTZ-36 ProfileScreen (P-15)', () => {
  beforeEach(async () => {
    mockPush.mockClear();
    mockReplace.mockClear();
    jest.restoreAllMocks();
    await sessionStore.getState().setSession({
      accessToken: 'access-p15',
      accessTokenExpiresAt: '2030-01-01T00:15:00Z',
      refreshToken: 'refresh-p15',
      refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
      user: {
        id: '01937c6a-4444-7000-8000-000000000004',
        email: 'corredor@terrun.test',
        displayName: 'Rowlis Trinidad',
        handle: 'rowlis.run',
        isEmailVerified: true,
        role: 'runner',
      },
    });
  });

  afterEach(async () => {
    await sessionStore.getState().clearSession('none');
  });

  it('displays runner profile, exact career/territory totals, and switches week/month/year comparison', async () => {
    const requestedPeriods: string[] = [];

    jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path, options) => {
      if (path === '/api/v1/me') {
        return makeMeFixture();
      }
      if (path === '/api/v1/me/territory') {
        return TERRITORY_FIXTURE;
      }
      if (path === '/api/v1/me/xp') {
        return XP_FIXTURE;
      }
      if (path === '/api/v1/me/summary') {
        const period = (options?.query?.period as SummaryPeriod | undefined) ?? 'week';
        requestedPeriods.push(period);
        return makeSummaryFixture(period);
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderProfileScreen();

    await waitFor(() => {
      expect(screen.getByText('Rowlis Trinidad')).toBeTruthy();
    });

    expect(screen.getByText('@rowlis.run · Santo Domingo')).toBeTruthy();

    fireEvent.press(screen.getByTestId('my-profile-tab-progress'));
    expect(screen.getByTestId('my-profile-xp-progress-level')).toHaveTextContent('Nivel 4');
    expect(screen.getByTestId('my-profile-xp-progress-total')).toHaveTextContent(
      '1450 XP en total',
    );
    expect(screen.getByTestId('my-profile-streak')).toHaveTextContent('3 sem.');
    await waitFor(() => {
      expect(screen.getByTestId('my-profile-xp-progress-fraction')).toHaveTextContent(
        '250 / 500 XP',
      );
    });
    expect(screen.getByTestId('my-profile-xp-progress-remaining')).toHaveTextContent(
      'Faltan 250 XP para nivel 5',
    );
    expect(screen.getByText('Conquista de zona')).toBeTruthy();
    expect(screen.getByText('+50 XP')).toBeTruthy();
    expect(screen.getByText('Ajuste de XP')).toBeTruthy();
    expect(screen.getByText('-50 XP')).toBeTruthy();

    fireEvent.press(screen.getByTestId('my-profile-tab-territory'));
    await waitFor(() => {
      expect(screen.getByTestId('my-profile-zones-progress-value')).toHaveTextContent('3');
    });
    expect(screen.getByTestId('my-profile-zones-conquered-value')).toHaveTextContent('14');
    expect(screen.getByTestId('my-profile-zones-owned')).toHaveTextContent('5');
    expect(screen.getByTestId('my-profile-zones-risk-value')).toHaveTextContent('1');
    expect(screen.getByTestId('my-profile-total-steals-value')).toHaveTextContent('2');

    fireEvent.press(screen.getByTestId('my-profile-tab-summary'));
    expect(screen.getByTestId('my-profile-total-activities-value')).toHaveTextContent('8');
    expect(screen.getByTestId('my-profile-total-distance-value')).toHaveTextContent('42.2 km');
    expect(screen.getByTestId('my-profile-total-time-value')).toHaveTextContent('3 h 30 min');

    // Default period: week (15.0 km vs 10.0 km -> +5.0 km)
    await waitFor(() => {
      expect(screen.getByTestId('summary-current-distance')).toHaveTextContent('15.0 km');
    });
    expect(screen.getByText('+5.0 km · +1 carrera')).toBeTruthy();

    // Switch to month -> 60.0 km vs 40.0 km -> +20.0 km
    fireEvent.press(screen.getByTestId('my-profile-period-month'));
    await waitFor(() => {
      expect(screen.getByTestId('summary-current-distance')).toHaveTextContent('60.0 km');
    });
    expect(screen.getByText('+20.0 km · +4 carreras')).toBeTruthy();

    // Switch to year -> 300.0 km vs 200.0 km -> +100.0 km
    fireEvent.press(screen.getByTestId('my-profile-period-year'));
    await waitFor(() => {
      expect(screen.getByTestId('summary-current-distance')).toHaveTextContent('300.0 km');
    });
    expect(screen.getByText('+100.0 km · +20 carreras')).toBeTruthy();
    expect([...new Set(requestedPeriods)]).toEqual(['week', 'month', 'year']);

    // The chosen period is still there after visiting another tab.
    fireEvent.press(screen.getByTestId('my-profile-tab-territory'));
    fireEvent.press(screen.getByTestId('my-profile-tab-summary'));
    expect(screen.getByText('+100.0 km · +20 carreras')).toBeTruthy();

    view.unmount();
  });

  it('shows Spanish empty states, the unverified email notice, and navigates to every screen of the profile', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/api/v1/me') {
        return makeMeFixture({ isEmailVerified: false, totalActivities: 0 });
      }
      if (path === '/api/v1/me/territory') {
        return { zonesConquered: 0, zonesInProgress: 0, zonesOwned: 0, zonesAtRisk: 0 };
      }
      if (path === '/api/v1/me/xp') {
        return {
          totalXp: 0,
          level: 1,
          currentLevelXp: 0,
          nextLevelXp: 100,
          items: [],
          nextCursor: null,
        };
      }
      return makeSummaryFixture('week', true);
    });
    const view = renderProfileScreen();

    await waitFor(() => {
      expect(screen.getByTestId('my-profile-empty-career')).toBeTruthy();
    });

    expect(screen.getByText(es.myProfile.emptyCareer)).toBeTruthy();
    expect(screen.queryByTestId('summary-current-distance')).toBeNull();
    fireEvent.press(screen.getByTestId('my-profile-record-button'));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/record');
    expect(screen.getByTestId('my-profile-unverified-card')).toBeTruthy();

    fireEvent.press(screen.getByTestId('my-profile-verify-email-button'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(auth)/verify-email',
      params: { email: 'corredor@terrun.test' },
    });

    fireEvent.press(screen.getByTestId('my-profile-history-button'));
    expect(mockPush).toHaveBeenCalledWith('/profile/activities');

    fireEvent.press(screen.getByTestId('my-profile-edit-button'));
    expect(mockPush).toHaveBeenCalledWith('/settings/profile');

    fireEvent.press(screen.getByTestId('my-profile-settings-button'));
    expect(mockPush).toHaveBeenCalledWith('/settings');

    fireEvent.press(screen.getByTestId('my-profile-tab-territory'));
    fireEvent.press(screen.getByTestId('my-profile-rankings-button'));
    expect(mockPush).toHaveBeenCalledWith('/leaderboards');
    fireEvent.press(screen.getByTestId('my-profile-map-button'));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/map');

    fireEvent.press(screen.getByTestId('my-profile-tab-progress'));
    expect(await screen.findByTestId('my-profile-xp-empty')).toBeTruthy();
    fireEvent.press(screen.getByTestId('my-profile-achievements-button'));
    expect(mockPush).toHaveBeenCalledWith('/achievements');
    fireEvent.press(screen.getByTestId('my-profile-challenges-button'));
    expect(mockPush).toHaveBeenCalledWith('/challenges');

    view.unmount();
  });

  it('shows recoverable XP error state when GET /me/xp fails without breaking P-15', async () => {
    let xpAttempts = 0;

    jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/api/v1/me') {
        return makeMeFixture();
      }
      if (path === '/api/v1/me/territory') {
        return TERRITORY_FIXTURE;
      }
      if (path === '/api/v1/me/xp') {
        xpAttempts += 1;
        if (xpAttempts === 1) {
          throw new Error('XP unavailable');
        }
        return XP_FIXTURE;
      }
      return makeSummaryFixture('week');
    });

    const view = renderProfileScreen();

    fireEvent.press(await screen.findByTestId('my-profile-tab-progress'));
    await waitFor(() => {
      expect(screen.getByTestId('my-profile-xp-error')).toBeTruthy();
    });
    // The level of `GET /me` stays on screen.
    expect(screen.getByTestId('my-profile-xp-progress-level')).toHaveTextContent('Nivel 4');
    expect(screen.getByText('Rowlis Trinidad')).toBeTruthy();

    fireEvent.press(screen.getByTestId('my-profile-xp-retry-button'));
    await waitFor(() => {
      expect(screen.getByTestId('my-profile-xp-progress-fraction')).toHaveTextContent(
        '250 / 500 XP',
      );
    });

    view.unmount();
  });

  it('tells a period without activities from an error that can be retried', async () => {
    let attempts = 0;
    jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/api/v1/me') {
        return makeMeFixture();
      }
      attempts += 1;
      if (attempts === 1) {
        throw new Error('Summary unavailable');
      }
      return makeSummaryFixture('week', true);
    });

    renderProfileScreen();

    fireEvent.press(await screen.findByTestId('my-profile-summary-retry'));
    expect(await screen.findByTestId('my-profile-empty-period')).toBeTruthy();
    expect(screen.getByText('0.0 km · 0 carreras')).toBeTruthy();
  });

  it('signs out from the settings', async () => {
    const logoutSpy = jest.spyOn(apiModule.apiClient, 'logout').mockResolvedValue(undefined);
    render(
      <QueryClientProvider client={createAppQueryClient()}>
        <SettingsScreen />
      </QueryClientProvider>,
    );

    fireEvent.press(screen.getByTestId('settings-profile-button'));
    expect(mockPush).toHaveBeenCalledWith('/settings/profile');
    fireEvent.press(screen.getByTestId('settings-permissions-button'));
    expect(mockPush).toHaveBeenCalledWith('/onboarding/permissions?from=profile');
    fireEvent.press(screen.getByTestId('settings-preferences-button'));
    expect(mockPush).toHaveBeenCalledWith('/settings/preferences');

    fireEvent.press(screen.getByTestId('settings-logout-button'));
    await waitFor(() => expect(logoutSpy).toHaveBeenCalledTimes(1));
  });
});
