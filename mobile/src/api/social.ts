import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { isValidUserId } from './achievements';
import { activityQueryKey, isValidActivityId, type ActivityResponse } from './activities';
import { apiClient } from './client';
import { feedQueryKey } from './feed';
import { blockedUsersQueryKey, type RunnerSummary } from './privacy';
import type { components } from './schema';

export type RunnerProfile = components['schemas']['RunnerProfileResponse'];
export type RunnerPage = components['schemas']['RunnerPage'];
export type RunnerTerritory = components['schemas']['RunnerTerritoryResponse'];
export type ActivityComment = components['schemas']['CommentResponse'];
export type CreateReportRequest = components['schemas']['CreateReportRequest'];
export type ReportTarget = NonNullable<components['schemas']['ReportTarget']>;
export type ReportReason = NonNullable<components['schemas']['ReportReason']>;

type Page<TItem> = { items: TItem[]; nextCursor: string | null };

const PAGE_SIZE = 20;
/** Limits of the API (LLD §3.3). */
export const RUNNER_SEARCH_MIN_LENGTH = 2;
export const RUNNER_SEARCH_MAX_LENGTH = 60;
export const COMMENT_MAX_LENGTH = 500;
export const REPORT_DETAILS_MAX_LENGTH = 500;

const usersQueryKey = ['users'] as const;
const followRequestsQueryKey = ['me', 'follow-requests'] as const;

function useIsAuthenticated(): boolean {
  return useSessionStore((state) => state.status === 'authenticated');
}

function usePagedQuery<TItem>(path: string, queryKey: readonly unknown[], enabled: boolean) {
  const isAuthenticated = useIsAuthenticated();
  return useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      apiClient.get<Page<TItem>>(path, { query: { limit: PAGE_SIZE, cursor: pageParam }, signal }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isAuthenticated && enabled,
  });
}

/** A follow or a block changes profiles, lists, searches and what the feed shows. */
function refreshRunners(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: usersQueryKey }),
    qc.invalidateQueries({ queryKey: followRequestsQueryKey }),
    qc.invalidateQueries({ queryKey: feedQueryKey }),
  ]);
}

export function useRunnerSearchQuery(text: string) {
  const search = text.trim();
  const isAuthenticated = useIsAuthenticated();
  return useQuery({
    queryKey: [...usersQueryKey, 'search', search],
    queryFn: ({ signal }) =>
      apiClient.get<RunnerSummary[]>('/api/v1/users', { query: { search }, signal }),
    enabled: isAuthenticated && search.replace(/^@+/, '').length >= RUNNER_SEARCH_MIN_LENGTH,
  });
}

export function useRunnerQuery(userId: string | undefined) {
  const isAuthenticated = useIsAuthenticated();
  return useQuery({
    queryKey: [...usersQueryKey, userId, 'profile'],
    queryFn: ({ signal }) => apiClient.get<RunnerProfile>(`/api/v1/users/${userId}`, { signal }),
    enabled: isAuthenticated && isValidUserId(userId),
  });
}

export function useRunnerTerritoryQuery(userId: string | undefined, enabled: boolean) {
  const isAuthenticated = useIsAuthenticated();
  return useQuery({
    queryKey: [...usersQueryKey, userId, 'territory'],
    queryFn: ({ signal }) =>
      apiClient.get<RunnerTerritory>(`/api/v1/users/${userId}/territory`, { signal }),
    enabled: isAuthenticated && isValidUserId(userId) && enabled,
  });
}

export function useRunnerActivitiesQuery(userId: string | undefined, enabled: boolean) {
  return usePagedQuery<components['schemas']['ActivityListItem']>(
    `/api/v1/users/${userId}/activities`,
    [...usersQueryKey, userId, 'activities'],
    isValidUserId(userId) && enabled,
  );
}

export type RunnerListKind = 'followers' | 'following';

export function useRunnerListQuery(userId: string | undefined, kind: RunnerListKind) {
  return usePagedQuery<RunnerSummary>(
    `/api/v1/users/${userId}/${kind}`,
    [...usersQueryKey, userId, kind],
    isValidUserId(userId),
  );
}

export function useFollowRequestsQuery(enabled: boolean) {
  return usePagedQuery<RunnerSummary>(
    '/api/v1/me/follow-requests',
    followRequestsQueryKey,
    enabled,
  );
}

export function useFollowMutation(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (follow: boolean) => {
      const path = `/api/v1/users/${userId}/follow`;
      await (follow ? apiClient.post(path) : apiClient.delete(path));
    },
    onSuccess: () => refreshRunners(qc),
  });
}

export function useAnswerFollowRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, accept }: { userId: string; accept: boolean }) =>
      apiClient.post(`/api/v1/me/follow-requests/${userId}/${accept ? 'accept' : 'reject'}`),
    onSuccess: () => refreshRunners(qc),
  });
}

export function useBlockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiClient.post(`/api/v1/users/${userId}/block`),
    onSuccess: () =>
      Promise.all([
        refreshRunners(qc),
        qc.invalidateQueries({ queryKey: blockedUsersQueryKey }),
        qc.invalidateQueries({ queryKey: ['activities'] }),
      ]),
  });
}

export function useKudosListQuery(activityId: string | undefined) {
  return usePagedQuery<RunnerSummary>(
    `/api/v1/activities/${activityId}/kudos`,
    ['activities', activityId, 'kudos'],
    isValidActivityId(activityId),
  );
}

export function useKudosMutation(activityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (give: boolean) => {
      const path = `/api/v1/activities/${activityId}/kudos`;
      await (give ? apiClient.post(path) : apiClient.delete(path));
    },
    onSuccess: (_, give) => {
      qc.setQueryData<ActivityResponse>(activityQueryKey(activityId), (activity) =>
        activity && activity.hasMyKudos !== give
          ? { ...activity, hasMyKudos: give, kudosCount: activity.kudosCount + (give ? 1 : -1) }
          : activity,
      );
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['activities', activityId, 'kudos'] }),
        qc.invalidateQueries({ queryKey: feedQueryKey }),
      ]);
    },
  });
}

export function useCommentsQuery(activityId: string) {
  return usePagedQuery<ActivityComment>(
    `/api/v1/activities/${activityId}/comments`,
    ['activities', activityId, 'comments'],
    isValidActivityId(activityId),
  );
}

function refreshComments(qc: QueryClient, activityId: string) {
  // The prefix also reads the activity again, with its number of comments
  return Promise.all([
    qc.invalidateQueries({ queryKey: activityQueryKey(activityId) }),
    qc.invalidateQueries({ queryKey: feedQueryKey }),
  ]);
}

export function useCreateCommentMutation(activityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      apiClient.post<ActivityComment>(`/api/v1/activities/${activityId}/comments`, { body }),
    onSuccess: () => refreshComments(qc, activityId),
  });
}

export function useDeleteCommentMutation(activityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => apiClient.delete(`/api/v1/comments/${commentId}`),
    onSuccess: () => refreshComments(qc, activityId),
  });
}

export function useCreateReportMutation() {
  return useMutation({
    mutationFn: (request: CreateReportRequest) => apiClient.post('/api/v1/reports', request),
  });
}
