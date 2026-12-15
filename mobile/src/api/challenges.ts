import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import { ApiError } from './errors';
import type { components } from './schema';

export type ChallengeMetric = components['schemas']['ChallengeMetric'];
export type ChallengeStatus = components['schemas']['ChallengeStatus'];
export type ChallengeResponse = components['schemas']['ChallengeResponse'];
export type MyChallengeProgress = components['schemas']['MyChallengeProgress'];
export type ChallengeStanding = components['schemas']['ChallengeStanding'];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidChallengeId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export const challengesQueryKey = ['challenges'] as const;

export function challengesListQueryKey(status: ChallengeStatus) {
  return ['challenges', 'list', status] as const;
}

export function challengeDetailQueryKey(id: string) {
  return ['challenges', id] as const;
}

export function challengeStandingsQueryKey(id: string) {
  return ['challenges', id, 'standings'] as const;
}

export function fetchChallenges(
  status: ChallengeStatus = 'active',
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ChallengeResponse[]> {
  return client.get<ChallengeResponse[]>('/api/v1/challenges', {
    query: { status },
    signal,
  });
}

export function fetchChallengeDetail(
  id: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ChallengeResponse> {
  if (!isValidChallengeId(id)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.get<ChallengeResponse>(`/api/v1/challenges/${encodeURIComponent(id)}`, { signal });
}

export function fetchChallengeStandings(
  id: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ChallengeStanding[]> {
  if (!isValidChallengeId(id)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.get<ChallengeStanding[]>(`/api/v1/challenges/${encodeURIComponent(id)}/standings`, {
    signal,
  });
}

export function enrollInChallenge(
  id: string,
  client: ApiClient = apiClient,
): Promise<ChallengeResponse> {
  if (!isValidChallengeId(id)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.post<ChallengeResponse>(`/api/v1/challenges/${encodeURIComponent(id)}/enrollment`);
}

export function leaveChallenge(id: string, client: ApiClient = apiClient): Promise<void> {
  if (!isValidChallengeId(id)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.delete<void>(`/api/v1/challenges/${encodeURIComponent(id)}/enrollment`);
}

function useIsAuthenticated(): boolean {
  return useSessionStore((state) => state.status === 'authenticated');
}

export function useChallengesQuery(status: ChallengeStatus = 'active') {
  const isAuthenticated = useIsAuthenticated();

  return useQuery({
    queryKey: challengesListQueryKey(status),
    queryFn: ({ signal }) => fetchChallenges(status, apiClient, signal),
    enabled: isAuthenticated,
  });
}

export function useChallengeDetailQuery(id: string | undefined) {
  const isAuthenticated = useIsAuthenticated();
  const validId = isValidChallengeId(id) ? id : undefined;

  return useQuery({
    queryKey: challengeDetailQueryKey(validId ?? 'invalid'),
    queryFn: ({ signal }) => fetchChallengeDetail(validId!, apiClient, signal),
    enabled: isAuthenticated && validId !== undefined,
  });
}

export function useChallengeStandingsQuery(id: string | undefined) {
  const isAuthenticated = useIsAuthenticated();
  const validId = isValidChallengeId(id) ? id : undefined;

  return useQuery({
    queryKey: challengeStandingsQueryKey(validId ?? 'invalid'),
    queryFn: ({ signal }) => fetchChallengeStandings(validId!, apiClient, signal),
    enabled: isAuthenticated && validId !== undefined,
  });
}

export function useEnrollChallengeMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => enrollInChallenge(id),
    onSuccess: async (updated) => {
      qc.setQueryData<ChallengeResponse>(challengeDetailQueryKey(updated.id), updated);
      await qc.invalidateQueries({ queryKey: challengesQueryKey });
    },
  });
}

export function useLeaveChallengeMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => leaveChallenge(id),
    onSuccess: async (_data, id) => {
      qc.setQueryData<ChallengeResponse>(challengeDetailQueryKey(id), (current) =>
        current
          ? {
              ...current,
              participants: Math.max(0, current.participants - (current.mine ? 1 : 0)),
              mine: null,
            }
          : current,
      );
      await qc.invalidateQueries({ queryKey: challengesQueryKey });
    },
  });
}
