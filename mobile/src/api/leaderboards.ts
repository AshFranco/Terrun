import { useQuery } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type LeaderboardMetric = components['schemas']['LeaderboardMetric'];
export type LeaderboardPeriod = components['schemas']['LeaderboardRange'];
export type LeaderboardScope = components['schemas']['LeaderboardScope'];
export type LeaderboardEntry = components['schemas']['LeaderboardEntry'];
export type LeaderboardPosition = components['schemas']['LeaderboardPosition'];
export type LeaderboardResponse = components['schemas']['LeaderboardResponse'];

/**
 * One request to `GET /leaderboards` (LLD §3.3, D-78). `ref` is the neighborhood id and only goes
 * with `scope = 'neighborhood'`; `limit` is left to the server (50).
 */
export type LeaderboardRequest = {
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
  scope: LeaderboardScope;
  ref: string | null;
};

export const leaderboardsQueryKey = ['leaderboards'] as const;

export function leaderboardQueryKey(request: LeaderboardRequest) {
  return [
    'leaderboards',
    request.scope,
    request.ref ?? 'none',
    request.metric,
    request.period,
  ] as const;
}

export function fetchLeaderboard(
  request: LeaderboardRequest,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<LeaderboardResponse> {
  const query: Record<string, string> = {
    metric: request.metric,
    period: request.period,
    scope: request.scope,
  };
  if (request.scope === 'neighborhood' && request.ref) {
    query.ref = request.ref;
  }
  return client.get<LeaderboardResponse>('/api/v1/leaderboards', { query, signal });
}

/**
 * P-23 (CTZ-45): the live ranking for the current period. `request = null` (a neighborhood that
 * is not chosen yet) keeps the query idle.
 */
export function useLeaderboardQuery(request: LeaderboardRequest | null) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery({
    queryKey: request ? leaderboardQueryKey(request) : [...leaderboardsQueryKey, 'idle'],
    queryFn: ({ signal }) => fetchLeaderboard(request!, apiClient, signal),
    enabled: isAuthenticated && request !== null,
  });
}
