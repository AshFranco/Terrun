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

/** Page size requested to `GET /api/v1/feed` (`LLD §3.3` allows 1 to 50). */
export const FEED_PAGE_SIZE = 20;

export const feedQueryKey = ['feed'] as const;

export function fetchFeed(
  cursor: string | undefined,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<FeedPage> {
  return client.get<FeedPage>('/api/v1/feed', {
    query: {
      limit: FEED_PAGE_SIZE,
      cursor,
    },
    signal,
  });
}

export function useFeedQuery() {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');

  return useInfiniteQuery<
    FeedPage,
    Error,
    InfiniteData<FeedPage, string | undefined>,
    typeof feedQueryKey,
    string | undefined
  >({
    queryKey: feedQueryKey,
    initialPageParam: undefined,
    queryFn: ({ pageParam, signal }) => fetchFeed(pageParam, apiClient, signal),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isAuthenticated,
  });
}
