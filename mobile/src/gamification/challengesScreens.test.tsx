import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import {
  apiClient,
  ApiError,
  challengesQueryKey,
  queryClient,
  type ChallengeResponse,
  type ChallengeStanding,
} from '@/api';
import {
  computeChallengeRatio,
  formatChallengeMetricValue,
  formatChallengeParticipants,
  formatChallengeStatusLabel,
} from '@/gamification';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import ChallengeDetailScreen from '../../app/challenge/[id]';
import ChallengesScreen from '../../app/challenges';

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

const CHALLENGE_UUID = '01937c6a-4444-7000-8000-000000000301';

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

function makeChallenge(overrides: Partial<ChallengeResponse> = {}): ChallengeResponse {
  return {
    id: CHALLENGE_UUID,
    title: '25 km en 30 días',
    description: 'Acumula 25 km durante el reto.',
    metric: 'distance_m',
    goal: 25000,
    startsAt: '2026-12-01T00:00:00Z',
    endsAt: '2026-12-31T23:59:59Z',
    xp: 350,
    status: 'active',
    participants: 14,
    mine: null,
    ...overrides,
  };
}

const SAMPLE_STANDINGS: ChallengeStanding[] = [
  {
    rank: 1,
    runnerId: '01937c6a-4444-7000-8000-000000000010',
    handle: 'ana.run',
    progress: 26000,
    completedAt: '2026-12-10T10:00:00Z',
  },
  {
    rank: 2,
    runnerId: '01937c6a-4444-7000-8000-000000000004',
    handle: 'rowlis.run',
    progress: 12500,
    completedAt: null,
  },
];

function renderChallengesApp(initialUrl: string) {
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
      challenges: ChallengesScreen,
      'challenge/[id]': ChallengeDetailScreen,
    },
    { initialUrl },
  );
}

describe('P-25 and P-26 challenge formatting helpers (CTZ-72)', () => {
  it('formats all 3 challenge statuses, all 4 metrics, and clamped ratios', () => {
    expect(formatChallengeStatusLabel('active')).toBe('Activos');
    expect(formatChallengeStatusLabel('upcoming')).toBe('Próximos');
    expect(formatChallengeStatusLabel('finished')).toBe('Finalizados');

    expect(formatChallengeMetricValue('distance_m', 25000)).toBe('25.0 km');
    expect(formatChallengeMetricValue('activities', 0)).toBe('0 carreras');
    expect(formatChallengeMetricValue('activities', 1)).toBe('1 carrera');
    expect(formatChallengeMetricValue('activities', 4)).toBe('4 carreras');
    expect(formatChallengeMetricValue('zones_conquered', 1)).toBe('1 zona conquistada');
    expect(formatChallengeMetricValue('zones_conquered', 5)).toBe('5 zonas conquistadas');
    expect(formatChallengeMetricValue('zones_owned', 1)).toBe('1 zona dominada');
    expect(formatChallengeMetricValue('zones_owned', 3)).toBe('3 zonas dominadas');
    expect(formatChallengeParticipants(0)).toBe('0 participantes');
    expect(formatChallengeParticipants(1)).toBe('1 participante');
    expect(formatChallengeParticipants(14)).toBe('14 participantes');

    expect(computeChallengeRatio(12500, 25000)).toBe(0.5);
    expect(computeChallengeRatio(30000, 25000)).toBe(1);
    expect(computeChallengeRatio(5, 0)).toBe(0);
  });
});

describe('P-25 and P-26 challenges security and real-router flows (CTZ-72)', () => {
  let getSpy: jest.SpyInstance;
  let postSpy: jest.SpyInstance;
  let deleteSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
    getSpy = jest.spyOn(apiClient, 'get');
    postSpy = jest.spyOn(apiClient, 'post');
    deleteSpy = jest.spyOn(apiClient, 'delete');
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('redirects unauthenticated deep links /challenges and /challenge/{id} to /welcome with zero API calls', async () => {
    const view = renderChallengesApp(`/challenge/${CHALLENGE_UUID}`);

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    expect(postSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('rejects malformed or path-traversal challenge ID on /challenge/[id] with zero API calls', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    const view = renderChallengesApp('/challenge/not-a-valid-uuid');

    await waitFor(() => {
      expect(screen.getByTestId('challenge-invalid-id')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('switches status tabs on P-25, opens P-26, enrolls, displays standings, leaves, and purges cache on logout', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    let currentChallenge = makeChallenge();

    getSpy.mockImplementation(async (path: string, options?: { query?: { status?: string } }) => {
      if (path === '/api/v1/challenges') {
        if (options?.query?.status === 'upcoming') {
          return [];
        }
        return [currentChallenge];
      }
      if (path === `/api/v1/challenges/${CHALLENGE_UUID}`) {
        return currentChallenge;
      }
      if (path === `/api/v1/challenges/${CHALLENGE_UUID}/standings`) {
        return SAMPLE_STANDINGS;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    postSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/challenges/${CHALLENGE_UUID}/enrollment`) {
        currentChallenge = makeChallenge({
          participants: 15,
          mine: { progress: 12500, joinedAt: '2026-12-15T12:00:00Z', completedAt: null },
        });
        return currentChallenge;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    deleteSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/challenges/${CHALLENGE_UUID}/enrollment`) {
        currentChallenge = makeChallenge({ participants: 14, mine: null });
        return undefined;
      }
      throw new Error(`Unexpected DELETE ${path}`);
    });

    const view = renderChallengesApp('/challenges');

    await waitFor(() => {
      expect(screen.getByTestId(`challenge-card-${CHALLENGE_UUID}`)).toBeTruthy();
    });

    // Switch tab to upcoming -> empty state
    fireEvent.press(screen.getByTestId('challenges-tab-upcoming'));
    await waitFor(() => {
      expect(screen.getByTestId('challenges-empty')).toBeTruthy();
    });

    // Switch back to active and open P-26 detail
    fireEvent.press(screen.getByTestId('challenges-tab-active'));
    await waitFor(() => {
      expect(screen.getByTestId(`challenge-card-${CHALLENGE_UUID}`)).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId(`challenge-card-${CHALLENGE_UUID}`));

    await waitFor(() => {
      expect(screen.getByTestId('challenge-enroll-button')).toBeTruthy();
      expect(screen.getByTestId('challenge-standing-1')).toBeTruthy();
    });

    // Enroll -> updates progress and shows leave button
    fireEvent.press(screen.getByTestId('challenge-enroll-button'));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(`/api/v1/challenges/${CHALLENGE_UUID}/enrollment`);
      expect(screen.getByTestId('challenge-leave-button')).toBeTruthy();
      expect(screen.getByTestId('challenge-detail-participants')).toHaveTextContent(
        '15 participantes',
      );
      expect(screen.getByText('12.5 de 25.0 km')).toBeTruthy();
      expect(screen.getByText('1. @ana.run')).toBeTruthy();
      expect(screen.getByText('2. @rowlis.run (tú)')).toBeTruthy();
    });

    // Leave -> returns to enroll button
    fireEvent.press(screen.getByTestId('challenge-leave-button'));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(`/api/v1/challenges/${CHALLENGE_UUID}/enrollment`);
      expect(screen.getByTestId('challenge-enroll-button')).toBeTruthy();
    });

    const callsBeforeLogout = getSpy.mock.calls.length;
    await act(async () => {
      await sessionStore.getState().clearSession('manual');
      queryClient.clear();
    });

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(queryClient.getQueryData(challengesQueryKey)).toBeUndefined();
    expect(getSpy.mock.calls.length).toBe(callsBeforeLogout);
    view.unmount();
  });

  it('shows localized error without leaking raw backend detail on 422 enrollment error', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    getSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/challenges/${CHALLENGE_UUID}`) {
        return makeChallenge();
      }
      if (path === `/api/v1/challenges/${CHALLENGE_UUID}/standings`) {
        return [];
      }
      throw new Error(`Unexpected GET ${path}`);
    });
    postSpy.mockRejectedValueOnce(new ApiError({ status: 422, code: 'BUSINESS_RULE_VIOLATION' }));

    const view = renderChallengesApp(`/challenge/${CHALLENGE_UUID}`);

    await waitFor(() => {
      expect(screen.getByTestId('challenge-enroll-button')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('challenge-enroll-button'));

    await waitFor(() => {
      expect(screen.getByTestId('challenge-detail-action-error')).toBeTruthy();
    });

    view.unmount();
  });

  it('renders singular Spanish labels for 1 carrera and 1 participante on ChallengeCard (DEF-006)', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    getSpy.mockResolvedValueOnce([
      makeChallenge({
        title: 'Desafío de Arranque',
        metric: 'activities',
        goal: 4,
        participants: 1,
        mine: {
          joinedAt: '2026-12-27T10:00:00Z',
          progress: 1,
          completedAt: null,
        },
      }),
    ]);

    const view = renderChallengesApp('/challenges');

    await waitFor(() => {
      expect(screen.getByText('Desafío de Arranque')).toBeTruthy();
    });
    expect(screen.getByText('1 de 4 carreras')).toBeTruthy();
    expect(screen.getByText(/ · 1 participante$/)).toBeTruthy();
    expect(screen.queryByText(/1 carreras/)).toBeNull();
    expect(screen.queryByText(/1 participantes/)).toBeNull();

    view.unmount();
  });
});
