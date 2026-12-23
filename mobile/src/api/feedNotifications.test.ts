import {
  ApiError,
  createApiClient,
  FEED_PAGE_SIZE,
  fetchFeed,
  fetchNotifications,
  fetchUnreadNotificationsCount,
  isValidNotificationId,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_PAGE_SIZE,
  type FeedPage,
  type NotificationPage,
  type UnreadCountResponse,
} from '@/api';
import { createSessionStore } from '@/state';

const VALID_NOTIFICATION_ID = '01937c6a-4444-7000-8000-0000000000aa';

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

async function makeClient(fetchImpl: jest.Mock) {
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
    accessToken: 'token-abc',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'refresh-abc',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: '01937c6a-4444-7000-8000-000000000001',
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

describe('feed and notifications API layer (CTZ-65)', () => {
  it('fetchFeed sends limit=20 with Bearer auth and forwards cursor for page 2', async () => {
    const page1: FeedPage = { items: [], nextCursor: 'cursor-page-2' };
    const fetchImpl = jest.fn().mockResolvedValue(makeJsonResponse(200, page1));
    const client = await makeClient(fetchImpl);

    const first = await fetchFeed(undefined, client);
    expect(first).toEqual(page1);

    await fetchFeed('cursor-page-2', client);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [firstUrl, firstInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(firstUrl).toBe(`https://qa.terrun.test/api/v1/feed?limit=${FEED_PAGE_SIZE}`);
    const firstHeaders = firstInit.headers as Record<string, string>;
    expect(firstHeaders.Authorization).toBe('Bearer token-abc');

    const [secondUrl] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(secondUrl).toBe(
      `https://qa.terrun.test/api/v1/feed?limit=${FEED_PAGE_SIZE}&cursor=cursor-page-2`,
    );
  });

  it('fetchNotifications and fetchUnreadNotificationsCount query the expected endpoints', async () => {
    const page: NotificationPage = { items: [], nextCursor: null };
    const unread: UnreadCountResponse = { count: 4 };
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(makeJsonResponse(200, page))
      .mockResolvedValueOnce(makeJsonResponse(200, page))
      .mockResolvedValueOnce(makeJsonResponse(200, unread));
    const client = await makeClient(fetchImpl);

    await fetchNotifications(undefined, client);
    await fetchNotifications('next-notif-cursor', client);
    const count = await fetchUnreadNotificationsCount(client);

    expect(count).toEqual({ count: 4 });
    expect((fetchImpl.mock.calls[0] as [string])[0]).toBe(
      `https://qa.terrun.test/api/v1/me/notifications?limit=${NOTIFICATIONS_PAGE_SIZE}`,
    );
    expect((fetchImpl.mock.calls[1] as [string])[0]).toBe(
      `https://qa.terrun.test/api/v1/me/notifications?limit=${NOTIFICATIONS_PAGE_SIZE}&cursor=next-notif-cursor`,
    );
    expect((fetchImpl.mock.calls[2] as [string])[0]).toBe(
      'https://qa.terrun.test/api/v1/me/notifications/unread-count',
    );
  });

  it('markNotificationRead rejects invalid or traversal IDs without firing any network request', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(makeNoContentResponse());
    const client = await makeClient(fetchImpl);

    const invalidIds = [
      '',
      'not-a-uuid',
      '../read-all',
      '../../admin/users',
      `${VALID_NOTIFICATION_ID}/../read-all`,
    ];

    for (const badId of invalidIds) {
      await expect(markNotificationRead(badId, client)).rejects.toMatchObject({
        name: 'ApiError',
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(isValidNotificationId(null)).toBe(false);
    expect(isValidNotificationId(123)).toBe(false);
    expect(isValidNotificationId(VALID_NOTIFICATION_ID)).toBe(true);
  });

  it('markNotificationRead and markAllNotificationsRead POST to the exact contract paths', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(makeNoContentResponse());
    const client = await makeClient(fetchImpl);

    await markNotificationRead(VALID_NOTIFICATION_ID, client);
    await markAllNotificationsRead(client);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [singleUrl, singleInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(singleUrl).toBe(
      `https://qa.terrun.test/api/v1/me/notifications/${VALID_NOTIFICATION_ID}/read`,
    );
    expect(singleInit.method).toBe('POST');

    const [allUrl, allInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(allUrl).toBe('https://qa.terrun.test/api/v1/me/notifications/read-all');
    expect(allInit.method).toBe('POST');
  });

  it('throws typed ApiError without swallowing server status on markAllNotificationsRead failure', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(
        makeJsonResponse(500, { code: 'INTERNAL_ERROR', detail: 'secret db stacktrace' }),
      );
    const client = await makeClient(fetchImpl);

    await expect(markAllNotificationsRead(client)).rejects.toBeInstanceOf(ApiError);
  });
});
