import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';

import {
  apiClient,
  ApiError,
  challengeDetailQueryKey,
  createApiClient,
  createAppQueryClient,
  enrollInChallenge,
  fetchAchievements,
  fetchChallengeDetail,
  fetchChallenges,
  fetchChallengeStandings,
  fetchUserAchievements,
  isValidChallengeId,
  isValidUserId,
  leaveChallenge,
  useAchievementsQuery,
  useChallengeDetailQuery,
  useChallengesQuery,
  useEnrollChallengeMutation,
  useLeaveChallengeMutation,
  type ChallengeResponse,
} from '@/api';
import { createSessionStore, sessionStore } from '@/state';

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

const VALID_USER_ID = '01937c6a-4444-7000-8000-000000000011';
const VALID_CHALLENGE_ID = '01937c6a-4444-7000-8000-000000000099';

function makeJsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function makeNoContentResponse(): Response {
  return {
    ok: true,
    status: 204,
    headers: { get: () => null },
    json: async () => undefined,
    text: async () => '',
  } as unknown as Response;
}

function makeChallenge(overrides: Partial<ChallengeResponse> = {}): ChallengeResponse {
  return {
    id: VALID_CHALLENGE_ID,
    title: '25 km en 30 días',
    description: 'Suma 25 km durante la edición activa.',
    metric: 'distance_m',
    goal: 25000,
    startsAt: '2026-12-01T00:00:00Z',
    endsAt: '2026-12-31T23:59:59Z',
    xp: 350,
    status: 'active',
    participants: 12,
    mine: null,
    ...overrides,
  };
}

async function makeAuthedClient(fetchImpl: jest.Mock) {
  const memory = new Map<string, string>();
  const store = createSessionStore({
    getItemAsync: async (key) => memory.get(key) ?? null,
    setItemAsync: async (key, value) => {
      memory.set(key, value);
    },
    deleteItemAsync: async (key) => {
      memory.delete(key);
    },
  });
  await store.getState().setSession({
    accessToken: 'token-gamification',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'refresh-gamification',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: VALID_USER_ID,
      email: 'runner@terrun.test',
      displayName: 'Runner',
      handle: 'runner.do',
      isEmailVerified: true,
      role: 'runner',
    },
  });

  return createApiClient({
    baseUrl: 'https://qa.terrun.test',
    fetchImpl,
    store,
  });
}

describe('achievements and challenges API layer (CTZ-72)', () => {
  it('fetches achievements catalog and another runner achievements with Bearer auth', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(makeJsonResponse(200, []))
      .mockResolvedValueOnce(makeJsonResponse(200, []));
    const client = await makeAuthedClient(fetchImpl);

    await fetchAchievements(client);
    await fetchUserAchievements(VALID_USER_ID, client);

    const [catalogUrl, catalogInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(catalogUrl).toBe('https://qa.terrun.test/api/v1/achievements');
    expect((catalogInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer token-gamification',
    );

    const [userUrl] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(userUrl).toBe(`https://qa.terrun.test/api/v1/users/${VALID_USER_ID}/achievements`);
  });

  it('rejects invalid or path-traversal IDs without firing any network request', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(makeJsonResponse(200, []));
    const client = await makeAuthedClient(fetchImpl);
    const badIds = ['', 'not-a-uuid', '../admin', '../../me', `${VALID_CHALLENGE_ID}/../admin`];

    for (const badId of badIds) {
      await expect(fetchUserAchievements(badId, client)).rejects.toMatchObject({
        name: 'ApiError',
        status: 400,
        code: 'VALIDATION_ERROR',
      });
      await expect(fetchChallengeDetail(badId, client)).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
      await expect(fetchChallengeStandings(badId, client)).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
      await expect(enrollInChallenge(badId, client)).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
      await expect(leaveChallenge(badId, client)).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(isValidUserId(null)).toBe(false);
    expect(isValidChallengeId(undefined)).toBe(false);
    expect(isValidChallengeId(VALID_CHALLENGE_ID)).toBe(true);
  });

  it('queries challenges by status, fetches detail and standings, and enrolls or leaves', async () => {
    const enrolled = makeChallenge({
      participants: 13,
      mine: { progress: 0, joinedAt: '2026-12-15T12:00:00Z', completedAt: null },
    });
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(makeJsonResponse(200, [makeChallenge()]))
      .mockResolvedValueOnce(makeJsonResponse(200, []))
      .mockResolvedValueOnce(makeJsonResponse(200, makeChallenge()))
      .mockResolvedValueOnce(makeJsonResponse(200, []))
      .mockResolvedValueOnce(makeJsonResponse(200, enrolled))
      .mockResolvedValueOnce(makeNoContentResponse());
    const client = await makeAuthedClient(fetchImpl);

    await fetchChallenges('active', client);
    await fetchChallenges('finished', client);
    await fetchChallengeDetail(VALID_CHALLENGE_ID, client);
    await fetchChallengeStandings(VALID_CHALLENGE_ID, client);
    const result = await enrollInChallenge(VALID_CHALLENGE_ID, client);
    await leaveChallenge(VALID_CHALLENGE_ID, client);

    expect(result).toEqual(enrolled);
    expect((fetchImpl.mock.calls[0] as [string])[0]).toBe(
      'https://qa.terrun.test/api/v1/challenges?status=active',
    );
    expect((fetchImpl.mock.calls[1] as [string])[0]).toBe(
      'https://qa.terrun.test/api/v1/challenges?status=finished',
    );
    expect((fetchImpl.mock.calls[2] as [string])[0]).toBe(
      `https://qa.terrun.test/api/v1/challenges/${VALID_CHALLENGE_ID}`,
    );
    expect((fetchImpl.mock.calls[3] as [string])[0]).toBe(
      `https://qa.terrun.test/api/v1/challenges/${VALID_CHALLENGE_ID}/standings`,
    );
    const [enrollUrl, enrollInit] = fetchImpl.mock.calls[4] as [string, RequestInit];
    expect(enrollUrl).toBe(
      `https://qa.terrun.test/api/v1/challenges/${VALID_CHALLENGE_ID}/enrollment`,
    );
    expect(enrollInit.method).toBe('POST');

    const [leaveUrl, leaveInit] = fetchImpl.mock.calls[5] as [string, RequestInit];
    expect(leaveUrl).toBe(
      `https://qa.terrun.test/api/v1/challenges/${VALID_CHALLENGE_ID}/enrollment`,
    );
    expect(leaveInit.method).toBe('DELETE');
  });

  it('preserves 422 BUSINESS_RULE_VIOLATION on finished enroll or completed leave', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      makeJsonResponse(422, {
        code: 'BUSINESS_RULE_VIOLATION',
        detail: 'Challenge already completed',
      }),
    );
    const client = await makeAuthedClient(fetchImpl);

    const err = await leaveChallenge(VALID_CHALLENGE_ID, client).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: 'BUSINESS_RULE_VIOLATION' });
  });

  it('disables gamification hooks when unauthenticated and updates detail cache on enroll/leave', async () => {
    const getSpy = jest.spyOn(apiClient, 'get');
    const postSpy = jest.spyOn(apiClient, 'post');
    const deleteSpy = jest.spyOn(apiClient, 'delete');
    const qc = createAppQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });

    const unauth = renderHook(
      () => ({
        achievements: useAchievementsQuery(),
        challenges: useChallengesQuery('active'),
        detail: useChallengeDetailQuery(VALID_CHALLENGE_ID),
      }),
      { wrapper },
    );

    expect(getSpy).not.toHaveBeenCalled();
    unauth.unmount();

    const enrolled = makeChallenge({
      participants: 13,
      mine: { progress: 0, joinedAt: '2026-12-15T12:00:00Z', completedAt: null },
    });
    postSpy.mockResolvedValueOnce(enrolled);
    deleteSpy.mockResolvedValueOnce(undefined);

    const mutations = renderHook(
      () => ({
        enroll: useEnrollChallengeMutation(),
        leave: useLeaveChallengeMutation(),
      }),
      { wrapper },
    );

    await act(async () => {
      await mutations.result.current.enroll.mutateAsync(VALID_CHALLENGE_ID);
    });
    await waitFor(() => {
      expect(qc.getQueryData(challengeDetailQueryKey(VALID_CHALLENGE_ID))).toEqual(enrolled);
    });

    await act(async () => {
      await mutations.result.current.leave.mutateAsync(VALID_CHALLENGE_ID);
    });
    await waitFor(() => {
      expect(
        qc.getQueryData<ChallengeResponse>(challengeDetailQueryKey(VALID_CHALLENGE_ID))?.mine,
      ).toBeNull();
      expect(
        qc.getQueryData<ChallengeResponse>(challengeDetailQueryKey(VALID_CHALLENGE_ID))
          ?.participants,
      ).toBe(12);
    });

    mutations.unmount();
    qc.clear();
    jest.restoreAllMocks();
  });
});
