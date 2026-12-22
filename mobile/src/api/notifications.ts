import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import { ApiError } from './errors';
import type { components } from './schema';

export type NotificationType = components['schemas']['NotificationType'];
export type NotificationResponse = components['schemas']['NotificationResponse'];
export type NotificationPage = components['schemas']['NotificationPage'];
export type UnreadCountResponse = components['schemas']['UnreadCountResponse'];

/** Page size requested to `GET /api/v1/me/notifications` (`LLD §3.3` allows 1 to 50). */
export const NOTIFICATIONS_PAGE_SIZE = 20;

const NOTIFICATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidNotificationId(value: unknown): value is string {
  return typeof value === 'string' && NOTIFICATION_ID_PATTERN.test(value);
}

export const notificationsQueryKey = ['me', 'notifications'] as const;
export const notificationsListQueryKey = ['me', 'notifications', 'list'] as const;
export const unreadNotificationsCountQueryKey = ['me', 'notifications', 'unread-count'] as const;

export function fetchNotifications(
  cursor: string | undefined,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<NotificationPage> {
  return client.get<NotificationPage>('/api/v1/me/notifications', {
    query: {
      limit: NOTIFICATIONS_PAGE_SIZE,
      cursor,
    },
    signal,
  });
}

export function fetchUnreadNotificationsCount(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<UnreadCountResponse> {
  return client.get<UnreadCountResponse>('/api/v1/me/notifications/unread-count', { signal });
}

export function markNotificationRead(id: string, client: ApiClient = apiClient): Promise<void> {
  if (!isValidNotificationId(id)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.post<void>(`/api/v1/me/notifications/${encodeURIComponent(id)}/read`);
}

export function markAllNotificationsRead(client: ApiClient = apiClient): Promise<void> {
  return client.post<void>('/api/v1/me/notifications/read-all');
}

function useIsAuthenticated(): boolean {
  return useSessionStore((state) => state.status === 'authenticated');
}

export function useNotificationsQuery() {
  const isAuthenticated = useIsAuthenticated();

  return useInfiniteQuery<
    NotificationPage,
    Error,
    InfiniteData<NotificationPage, string | undefined>,
    typeof notificationsListQueryKey,
    string | undefined
  >({
    queryKey: notificationsListQueryKey,
    initialPageParam: undefined,
    queryFn: ({ pageParam, signal }) => fetchNotifications(pageParam, apiClient, signal),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isAuthenticated,
  });
}

export function useUnreadNotificationsCountQuery() {
  const isAuthenticated = useIsAuthenticated();

  return useQuery({
    queryKey: unreadNotificationsCountQueryKey,
    queryFn: ({ signal }) => fetchUnreadNotificationsCount(apiClient, signal),
    enabled: isAuthenticated,
  });
}

export function useMarkNotificationReadMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: async (_data, id) => {
      const nowIso = new Date().toISOString();
      let wasUnread = false;

      qc.setQueryData<InfiniteData<NotificationPage, string | undefined>>(
        notificationsListQueryKey,
        (current) => {
          if (!current) {
            return current;
          }
          return {
            ...current,
            pages: current.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => {
                if (item.id === id && item.readAt === null) {
                  wasUnread = true;
                  return { ...item, readAt: nowIso };
                }
                return item;
              }),
            })),
          };
        },
      );

      if (wasUnread) {
        qc.setQueryData<UnreadCountResponse>(unreadNotificationsCountQueryKey, (prev) =>
          prev ? { count: Math.max(0, prev.count - 1) } : prev,
        );
      }

      await qc.invalidateQueries({ queryKey: notificationsQueryKey });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: async () => {
      const nowIso = new Date().toISOString();

      qc.setQueryData<InfiniteData<NotificationPage, string | undefined>>(
        notificationsListQueryKey,
        (current) => {
          if (!current) {
            return current;
          }
          return {
            ...current,
            pages: current.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.readAt === null ? { ...item, readAt: nowIso } : item,
              ),
            })),
          };
        },
      );

      qc.setQueryData<UnreadCountResponse>(unreadNotificationsCountQueryKey, { count: 0 });
      await qc.invalidateQueries({ queryKey: notificationsQueryKey });
    },
  });
}
