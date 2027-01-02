import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type ActivityType = components['schemas']['ActivityType'];
export type ActivityStatus = components['schemas']['ActivityStatus'];
export type ActivityVisibility = components['schemas']['Visibility'];
export type ActivityListItem = components['schemas']['ActivityListItem'];
export type ActivityPage = components['schemas']['ActivityPage'];
export type ActivityResponse = components['schemas']['ActivityResponse'];
export type ActivityRoute = components['schemas']['RouteResponse'];
export type ActivityZone = components['schemas']['ActivityZoneResponse'];
export type ActivitySplit = components['schemas']['SplitResponse'];
export type ActivityUploadResponse = components['schemas']['ActivityUploadResponse'];
export type CreateActivityRequest = components['schemas']['CreateActivityRequest'];
export type GpsPointRequest = components['schemas']['GpsPointRequest'];
export type UpdateActivityRequest = components['schemas']['UpdateActivityRequest'];

export type ActivityHistoryFilters = {
  type?: ActivityType;
  /** Inclusive lower bound over `startedAt` (ISO 8601, UTC). */
  from?: string;
  /** Exclusive upper bound over `startedAt` (ISO 8601, UTC). */
  to?: string;
};

/** Page size requested to `GET /me/activities` (LLD §3.3 allows 1 to 50). */
export const ACTIVITY_PAGE_SIZE = 20;

/** While an activity is still being processed, P-11 refreshes it at this pace (LLD §4.1). */
export const ACTIVITY_PROCESSING_POLL_MS = 5000;

/**
 * P-09 stops polling after this long: if the upload-time processing failed, the activity stays
 * `pending` until the hourly job runs, and polling that long would be hundreds of requests.
 */
export const ACTIVITY_SUMMARY_POLL_LIMIT_MS = 120_000;

/** Successful fetches already made times the poll interval is the time spent polling. */
export function hasActivityPollingExpired(dataUpdateCount: number, limitMs: number): boolean {
  return Math.max(0, dataUpdateCount - 1) * ACTIVITY_PROCESSING_POLL_MS >= limitMs;
}

const ACTIVITY_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route params can come from a deep link, so only well-formed UUIDs reach the API path. */
export function isValidActivityId(value: unknown): value is string {
  return typeof value === 'string' && ACTIVITY_ID_PATTERN.test(value);
}

export const myActivitiesQueryKey = ['me', 'activities'] as const;

export function myActivitiesListQueryKey(filters: ActivityHistoryFilters) {
  return [...myActivitiesQueryKey, filters] as const;
}

export function activityQueryKey(id: string) {
  return ['activities', id] as const;
}

export function activitySplitsQueryKey(id: string) {
  return ['activities', id, 'splits'] as const;
}

export function activityRouteQueryKey(id: string) {
  return ['activities', id, 'route'] as const;
}

function activityPath(id: string, suffix: string = ''): string {
  return `/api/v1/activities/${encodeURIComponent(id)}${suffix}`;
}

export function fetchMyActivities(
  filters: ActivityHistoryFilters,
  cursor: string | undefined,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ActivityPage> {
  return client.get<ActivityPage>('/api/v1/me/activities', {
    query: {
      type: filters.type,
      from: filters.from,
      to: filters.to,
      limit: ACTIVITY_PAGE_SIZE,
      cursor,
    },
    signal,
  });
}

export function fetchActivity(
  id: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ActivityResponse> {
  return client.get<ActivityResponse>(activityPath(id), { signal });
}

export function fetchActivitySplits(
  id: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ActivitySplit[]> {
  return client.get<ActivitySplit[]>(activityPath(id, '/splits'), { signal });
}

export function fetchActivityRoute(
  id: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ActivityRoute> {
  return client.get<ActivityRoute>(activityPath(id, '/route'), { signal });
}

export function uploadActivity(
  payload: CreateActivityRequest,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ActivityUploadResponse> {
  return client.post<ActivityUploadResponse>('/api/v1/activities', payload, { signal });
}

export function updateActivity(
  id: string,
  patch: UpdateActivityRequest,
  client: ApiClient = apiClient,
): Promise<ActivityResponse> {
  return client.patch<ActivityResponse>(activityPath(id), patch);
}

export function deleteActivity(id: string, client: ApiClient = apiClient): Promise<void> {
  return client.delete<void>(activityPath(id));
}

function useIsAuthenticated(): boolean {
  return useSessionStore((state) => state.status === 'authenticated');
}

export function useMyActivitiesQuery(filters: ActivityHistoryFilters) {
  const isAuthenticated = useIsAuthenticated();

  return useInfiniteQuery<
    ActivityPage,
    Error,
    InfiniteData<ActivityPage, string | undefined>,
    ReturnType<typeof myActivitiesListQueryKey>,
    string | undefined
  >({
    queryKey: myActivitiesListQueryKey(filters),
    initialPageParam: undefined,
    queryFn: ({ pageParam, signal }) => fetchMyActivities(filters, pageParam, apiClient, signal),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isAuthenticated,
  });
}

export function useActivityQuery(id: string | undefined, options?: { pollLimitMs?: number }) {
  const isAuthenticated = useIsAuthenticated();
  const safeId = isValidActivityId(id) ? id : undefined;

  return useQuery({
    queryKey: activityQueryKey(safeId ?? 'invalid'),
    queryFn: ({ signal }) => fetchActivity(safeId!, apiClient, signal),
    enabled: isAuthenticated && safeId !== undefined,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      const isProcessing = status === 'pending' || status === 'processing';
      if (!isProcessing) {
        return false;
      }
      if (
        options?.pollLimitMs !== undefined &&
        hasActivityPollingExpired(query.state.dataUpdateCount, options.pollLimitMs)
      ) {
        return false;
      }
      return ACTIVITY_PROCESSING_POLL_MS;
    },
  });
}

export function useActivitySplitsQuery(id: string | undefined, enabled: boolean) {
  const isAuthenticated = useIsAuthenticated();
  const safeId = isValidActivityId(id) ? id : undefined;

  return useQuery({
    queryKey: activitySplitsQueryKey(safeId ?? 'invalid'),
    queryFn: ({ signal }) => fetchActivitySplits(safeId!, apiClient, signal),
    enabled: isAuthenticated && safeId !== undefined && enabled,
  });
}

export function useActivityRouteQuery(id: string | undefined, enabled: boolean) {
  const isAuthenticated = useIsAuthenticated();
  const safeId = isValidActivityId(id) ? id : undefined;

  return useQuery({
    queryKey: activityRouteQueryKey(safeId ?? 'invalid'),
    queryFn: ({ signal }) => fetchActivityRoute(safeId!, apiClient, signal),
    enabled: isAuthenticated && safeId !== undefined && enabled,
  });
}

export function useUpdateActivityMutation(id: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (patch: UpdateActivityRequest) => updateActivity(id, patch),
    onSuccess: async (updated) => {
      qc.setQueryData(activityQueryKey(id), updated);
      // A new type recalculates calories, so period totals can change too
      await Promise.all([
        qc.invalidateQueries({ queryKey: myActivitiesQueryKey }),
        qc.invalidateQueries({ queryKey: ['me', 'summary'] }),
      ]);
    },
  });
}

export function useDeleteActivityMutation(id: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => deleteActivity(id),
    onSuccess: async () => {
      qc.removeQueries({ queryKey: activityQueryKey(id) });
      // Deleting reverts stats, territory and XP on the server (LLD §4.5)
      await qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}
