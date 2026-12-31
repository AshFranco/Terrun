import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type FeedItemKind = components['schemas']['FeedItemKind'];
export type FeedRunner = components['schemas']['FeedRunner'];
export type FeedZone = components['schemas']['FeedZone'];
export type FeedActivity = components['schemas']['FeedActivity'];
export type FeedAchievement = components['schemas']['FeedAchievement'];
export type FeedItem = components['schemas']['FeedItem'];
export type FeedPage = components['schemas']['FeedPage'];
/** Everybody, or only the runner and whoever they follow. */
export type FeedScope = 'community' | 'following';

/** Page size requested to `GET /api/v1/feed` (`LLD §3.3` allows 1 to 50). */
export const FEED_PAGE_SIZE = 20;

export const feedQueryKey = ['feed'] as const;

export function fetchFeed(
  cursor: string | undefined,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
  scope: FeedScope = 'community',
): Promise<FeedPage> {
  return client.get<FeedPage>('/api/v1/feed', {
    query: {
      limit: FEED_PAGE_SIZE,
      cursor,
      // The community is the default of the API
      scope: scope === 'community' ? undefined : scope,
    },
    signal,
  });
}

export function useFeedQuery(scope: FeedScope = 'community') {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');

  return useInfiniteQuery<
    FeedPage,
    Error,
    InfiniteData<FeedPage, string | undefined>,
    readonly string[],
    string | undefined
  >({
    queryKey: scope === 'community' ? feedQueryKey : [...feedQueryKey, scope],
    initialPageParam: undefined,
    queryFn: ({ pageParam, signal }) => fetchFeed(pageParam, apiClient, signal, scope),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isAuthenticated,
  });
}
