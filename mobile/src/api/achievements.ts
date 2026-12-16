import { useQuery } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import { ApiError } from './errors';
import type { components } from './schema';

export type AchievementCategory = components['schemas']['AchievementCategory'];
export type AchievementResponse = components['schemas']['AchievementResponse'];
export type EarnedAchievementResponse = components['schemas']['EarnedAchievementResponse'];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUserId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export const achievementsQueryKey = ['achievements'] as const;

export function userAchievementsQueryKey(userId: string) {
  return ['users', userId, 'achievements'] as const;
}

export function fetchAchievements(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<AchievementResponse[]> {
  return client.get<AchievementResponse[]>('/api/v1/achievements', { signal });
}

export function fetchUserAchievements(
  userId: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<EarnedAchievementResponse[]> {
  if (!isValidUserId(userId)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.get<EarnedAchievementResponse[]>(
    `/api/v1/users/${encodeURIComponent(userId)}/achievements`,
    { signal },
  );
}

function useIsAuthenticated(): boolean {
  return useSessionStore((state) => state.status === 'authenticated');
}

export function useAchievementsQuery() {
  const isAuthenticated = useIsAuthenticated();

  return useQuery({
    queryKey: achievementsQueryKey,
    queryFn: ({ signal }) => fetchAchievements(apiClient, signal),
    enabled: isAuthenticated,
  });
}

export function useUserAchievementsQuery(userId: string | undefined) {
  const isAuthenticated = useIsAuthenticated();
  const validId = isValidUserId(userId) ? userId : undefined;

  return useQuery({
    queryKey: userAchievementsQueryKey(validId ?? 'invalid'),
    queryFn: ({ signal }) => fetchUserAchievements(validId!, apiClient, signal),
    enabled: isAuthenticated && validId !== undefined,
  });
}
