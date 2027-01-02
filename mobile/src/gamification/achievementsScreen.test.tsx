import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import {
  achievementsQueryKey,
  apiClient,
  queryClient,
  type AchievementResponse,
  type MeResponse,
  type XpResponse,
} from '@/api';
import {
  computeAchievementRatio,
  formatAchievementCategoryLabel,
  formatAchievementProgressText,
} from '@/gamification';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import AchievementsScreen from '../../app/achievements';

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

const SAMPLE_XP: XpResponse = {
  totalXp: 850,
  level: 3,
  currentLevelXp: 600,
  nextLevelXp: 1100,
  items: [],
  nextCursor: null,
};

const SAMPLE_ME: MeResponse = {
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
    currentStreakWeeks: 4,
    longestStreakWeeks: 7,
    lastActivityAt: '2026-12-14T11:00:00Z',
  },
};

const SAMPLE_ACHIEVEMENTS: AchievementResponse[] = [
  {
    code: 'first_territory',
    name: 'Bandera plantada',
    description: 'Conquista tu primera zona hexagonal.',
    icon: 'flag',
    category: 'territory',
    xp: 50,
    isEarned: true,
    earnedAt: '2026-12-10T10:00:00Z',
    progress: 1,
    target: 1,
  },
  {
    code: 'distance_50k',
    name: 'Medio centenar',
    description: 'Acumula 50 km corriendo.',
    icon: 'road',
    category: 'distance',
    xp: 150,
    isEarned: false,
    earnedAt: null,
    progress: 25000,
    target: 50000,
  },
  {
    code: 'early_bird',
    name: 'Madrugador',
    description: 'Completa una carrera antes de las 7:00 a. m.',
    icon: 'sun',
    category: 'special',
    xp: 100,
    isEarned: false,
    earnedAt: null,
    progress: null,
    target: 1,
  },
];

function renderAchievementsApp(initialUrl: string) {
  return renderRouter(
    {
      _layout: RootLayout,
      index: () => <Text testID="index-screen">Index</Text>,
      '(auth)/_layout': AuthLayout,
      '(auth)/welcome': () => <Text testID="welcome-screen">Bienvenida</Text>,
      '(auth)/login': () => <Text testID="login-screen">Login</Text>,
      '(auth)/register': () => <Text testID="register-screen">Registro</Text>,
      '(auth)/verify-email': () => <Text testID="verify-email-screen">Verify</Text>,
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/map': () => <Text testID="map-screen">Mapa</Text>,
      '(tabs)/profile': () => <Text testID="profile-screen">Perfil</Text>,
      achievements: AchievementsScreen,
    },
    { initialUrl },
  );
}

describe('P-24 achievements formatting helpers (CTZ-72)', () => {
  it('formats categories, ratios and progress text for distance and counts', () => {
    expect(formatAchievementCategoryLabel('all')).toBe('Todas');
    expect(formatAchievementCategoryLabel('territory')).toBe('Territorio');
    expect(computeAchievementRatio(25000, 50000)).toBe(0.5);
    expect(computeAchievementRatio(null, 1)).toBeNull();
    expect(formatAchievementProgressText(SAMPLE_ACHIEVEMENTS[1]!)).toBe('25.0 km / 50.0 km');
    expect(formatAchievementProgressText(SAMPLE_ACHIEVEMENTS[0]!)).toBe('1 / 1');
    expect(formatAchievementProgressText(SAMPLE_ACHIEVEMENTS[2]!)).toBeNull();
  });
});

describe('P-24 achievements screen security and router flows (CTZ-72)', () => {
  let getSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
    getSpy = jest.spyOn(apiClient, 'get');
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('redirects unauthenticated deep link /achievements to /welcome with zero API calls', async () => {
    const view = renderAchievementsApp('/achievements');

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('renders streaks, earned and in-progress achievements, filters by category, and purges cache on logout', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/achievements') return SAMPLE_ACHIEVEMENTS;
      if (path === '/api/v1/me/xp') return SAMPLE_XP;
      if (path === '/api/v1/me') return SAMPLE_ME;
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderAchievementsApp('/achievements');

    await waitFor(() => {
      expect(screen.getByTestId('achievements-summary')).toHaveTextContent(
        '1 de 3 logros desbloqueados',
      );
    });

    expect(screen.getByTestId('achievements-current-streak')).toHaveTextContent('4 sem.');
    expect(screen.getByTestId('achievements-longest-streak')).toHaveTextContent(
      'Racha semanal · mejor racha: 7 sem.',
    );
    expect(screen.getByText('Bandera plantada')).toBeTruthy();

    // A pending one says how much is missing, and an earned one when it was
    fireEvent.press(screen.getByTestId('achievement-card-distance_50k'));
    expect(screen.getByText('Acumula 50 km corriendo.')).toBeTruthy();
    expect(screen.getByTestId('achievement-sheet-progress')).toHaveTextContent('25.0 km / 50.0 km');
    fireEvent.press(screen.getByTestId('achievement-sheet-done'));
    fireEvent.press(screen.getByTestId('achievement-card-first_territory'));
    expect(screen.getByTestId('achievement-sheet-status')).toHaveTextContent(
      'Desbloqueado · 10 dic 2026',
    );
    expect(screen.queryByTestId('achievement-sheet-progress')).toBeNull();
    fireEvent.press(screen.getByTestId('achievement-sheet-done'));

    fireEvent.press(screen.getByTestId('achievements-filter-territory'));

    expect(screen.getByText('Bandera plantada')).toBeTruthy();
    expect(screen.queryByText('Medio centenar')).toBeNull();

    const callsBeforeLogout = getSpy.mock.calls.length;
    await act(async () => {
      await sessionStore.getState().clearSession('manual');
      queryClient.clear();
    });

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(queryClient.getQueryData(achievementsQueryKey)).toBeUndefined();
    expect(getSpy.mock.calls.length).toBe(callsBeforeLogout);
    view.unmount();
  });

  it('hides raw backend error details on failure and recovers on retry', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    let shouldFail = true;
    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/achievements') {
        if (shouldFail) throw new Error('INTERNAL_SQL_SECRET_LEAK');
        return [];
      }
      if (path === '/api/v1/me/xp') return SAMPLE_XP;
      if (path === '/api/v1/me') return SAMPLE_ME;
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderAchievementsApp('/achievements');

    await waitFor(
      () => {
        expect(screen.getByTestId('achievements-error')).toBeTruthy();
      },
      { timeout: 4000 },
    );
    expect(screen.queryByText(/INTERNAL_SQL_SECRET_LEAK/i)).toBeNull();

    shouldFail = false;
    fireEvent.press(screen.getByTestId('achievements-retry-button'));

    await waitFor(() => {
      expect(screen.getByTestId('achievements-empty')).toBeTruthy();
    });

    view.unmount();
  });
});
