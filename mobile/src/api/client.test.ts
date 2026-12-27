import { createSessionStore, type AuthResponse, type TokenStorage } from '@/state';

import { createApiClient, type FetchLike } from './client';
import { ApiError, NetworkError } from './errors';

function createMemoryStorage(): TokenStorage {
  const map = new Map<string, string>();
  return {
    getItemAsync: async (key) => map.get(key) ?? null,
    setItemAsync: async (key, value) => {
      map.set(key, value);
    },
    deleteItemAsync: async (key) => {
      map.delete(key);
    },
  };
}

function makeAuthResponse(suffix: string): AuthResponse {
  return {
    accessToken: `access-${suffix}`,
    accessTokenExpiresAt: '2026-12-01T12:15:00Z',
    refreshToken: `refresh-${suffix}`,
    refreshTokenExpiresAt: '2026-12-31T12:00:00Z',
    user: {
      id: '01937c6a-2222-7000-8000-000000000002',
      email: 'runner@example.test',
      displayName: 'Runner',
      handle: 'runner',
      isEmailVerified: true,
      role: 'runner',
    },
  };
}

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  const isProblem = status >= 400;
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {
      'content-type': isProblem ? 'application/problem+json' : 'application/json',
      ...headers,
    },
  });
}

describe('createApiClient', () => {
  it('rotates tokens once (single-flight) when concurrent requests receive 401 INVALID_TOKEN', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('initial'));

    let refreshCallCount = 0;
    const seenAuthHeaders: string[] = [];

    const fetchImpl: FetchLike = jest.fn(async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCallCount += 1;
        const body = JSON.parse(String(init?.body)) as { refreshToken: string };
        expect(body.refreshToken).toBe('refresh-initial');
        await new Promise((resolve) => setTimeout(resolve, 15));
        return jsonResponse(200, makeAuthResponse('rotated'));
      }

      seenAuthHeaders.push(headers.Authorization ?? '');
      if (headers.Authorization === 'Bearer access-initial') {
        return jsonResponse(401, {
          status: 401,
          code: 'INVALID_TOKEN',
          traceId: 'trace-expired',
        });
      }

      expect(headers.Authorization).toBe('Bearer access-rotated');
      return jsonResponse(200, { ok: true, url });
    });

    const client = createApiClient({
      baseUrl: 'https://api.terrun.test',
      fetchImpl,
      store,
      deviceLabel: 'Jest Test Phone',
    });

    const results = await Promise.all([
      client.get<{ ok: boolean; url: string }>('/api/v1/me'),
      client.get<{ ok: boolean; url: string }>('/api/v1/me/summary', { query: { period: 'week' } }),
      client.get<{ ok: boolean; url: string }>('/api/v1/me/activities'),
      client.get<{ ok: boolean; url: string }>('/api/v1/me/territory'),
      client.get<{ ok: boolean; url: string }>('/api/v1/me/notifications/unread-count'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(results).toHaveLength(5);
    expect(results[1]?.url).toBe('https://api.terrun.test/api/v1/me/summary?period=week');
    expect(store.getState().accessToken).toBe('access-rotated');
    expect(store.getState().refreshToken).toBe('refresh-rotated');
    expect(seenAuthHeaders.filter((h) => h === 'Bearer access-rotated')).toHaveLength(5);
  });

  it('clears the session with reason expired when /auth/refresh rejects with 401 INVALID_TOKEN', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('stale'));
    const onSessionCleared = jest.fn();

    const fetchImpl: FetchLike = jest.fn(async (url) => {
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse(401, {
          status: 401,
          code: 'INVALID_TOKEN',
          traceId: 'trace-revoked',
        });
      }

      return jsonResponse(401, {
        status: 401,
        code: 'INVALID_TOKEN',
        traceId: 'trace-initial',
      });
    });

    const client = createApiClient({
      baseUrl: 'https://api.terrun.test',
      fetchImpl,
      store,
      onSessionCleared,
    });

    await expect(client.get('/api/v1/me')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
    });

    expect(store.getState().status).toBe('unauthenticated');
    expect(store.getState().lastSignOutReason).toBe('expired');
    expect(store.getState().refreshToken).toBeNull();
    expect(onSessionCleared).toHaveBeenCalledTimes(1);
  });

  it('never triggers token refresh on 401 INVALID_CREDENTIALS from login', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().clearSession();
    let refreshCalled = false;

    const fetchImpl: FetchLike = jest.fn(async (url) => {
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCalled = true;
      }

      return jsonResponse(401, {
        status: 401,
        code: 'INVALID_CREDENTIALS',
        traceId: 'trace-login',
      });
    });

    const client = createApiClient({
      baseUrl: 'https://api.terrun.test',
      fetchImpl,
      store,
    });

    await expect(
      client.post('/api/v1/auth/login', { email: 'a@b.test', password: 'wrong' }, { auth: false }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(refreshCalled).toBe(false);
  });

  it('preserves stored refresh token if /auth/refresh fails due to temporary offline network error', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('offline'));

    const fetchImpl: FetchLike = jest.fn(async (url) => {
      if (url.endsWith('/api/v1/auth/refresh')) {
        throw new Error('Network unreachable');
      }

      return jsonResponse(401, {
        status: 401,
        code: 'INVALID_TOKEN',
        traceId: 'trace-expired',
      });
    });

    const client = createApiClient({
      baseUrl: 'https://api.terrun.test',
      fetchImpl,
      store,
    });

    await expect(client.get('/api/v1/me')).rejects.toBeInstanceOf(NetworkError);
    expect(store.getState().status).toBe('authenticated');
    expect(store.getState().refreshToken).toBe('refresh-offline');
  });

  it('revokes refresh token on logout and clears local session even when offline', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('active'));
    const onSessionCleared = jest.fn();

    const fetchImpl: FetchLike = jest.fn(async () => {
      throw new Error('Offline during logout');
    });

    const client = createApiClient({
      baseUrl: 'https://api.terrun.test',
      fetchImpl,
      store,
      onSessionCleared,
    });

    await client.logout();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(store.getState().status).toBe('unauthenticated');
    expect(store.getState().lastSignOutReason).toBe('manual');
    expect(onSessionCleared).toHaveBeenCalledTimes(1);
  });
  it('rotates first and revokes the new refresh token when logout finds the access token expired', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('stale'));
    const calls: { path: string; auth: string; refreshToken?: string }[] = [];

    const fetchImpl: FetchLike = jest.fn(async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? (JSON.parse(String(init.body)) as { refreshToken?: string }) : {};
      const path = url.replace('https://api.terrun.test/api/v1', '');
      calls.push({ path, auth: headers.Authorization ?? '', refreshToken: body.refreshToken });
      if (path === '/auth/refresh') {
        return jsonResponse(200, makeAuthResponse('rotated'));
      }
      if (headers.Authorization === 'Bearer access-stale') {
        return jsonResponse(401, { status: 401, code: 'INVALID_TOKEN' });
      }
      return new Response(null, { status: 204 });
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });
    await client.logout();

    expect(calls).toEqual([
      { path: '/auth/logout', auth: 'Bearer access-stale', refreshToken: 'refresh-stale' },
      { path: '/auth/refresh', auth: '', refreshToken: 'refresh-stale' },
      { path: '/auth/logout', auth: 'Bearer access-rotated', refreshToken: 'refresh-rotated' },
    ]);
    expect(store.getState().status).toBe('unauthenticated');
    expect(store.getState().lastSignOutReason).toBe('manual');
  });

  it('does not sign the runner back in when logout happens while a refresh is in flight', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('initial'));
    let releaseRefresh: () => void = () => undefined;
    const revoked: string[] = [];

    const fetchImpl: FetchLike = jest.fn(async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith('/auth/refresh')) {
        await new Promise<void>((resolve) => {
          releaseRefresh = resolve;
        });
        return jsonResponse(200, makeAuthResponse('rotated'));
      }
      if (url.endsWith('/auth/logout')) {
        revoked.push((JSON.parse(String(init?.body)) as { refreshToken: string }).refreshToken);
        return new Response(null, { status: 204 });
      }
      if (headers.Authorization === 'Bearer access-initial') {
        return jsonResponse(401, { status: 401, code: 'INVALID_TOKEN' });
      }
      return jsonResponse(200, { ok: true });
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });
    const pending = client.get('/api/v1/me');
    await new Promise((resolve) => setTimeout(resolve, 5));

    const logout = client.logout();
    releaseRefresh();
    await logout;
    await pending.catch(() => undefined);

    expect(store.getState().status).toBe('unauthenticated');
    expect(store.getState().refreshToken).toBeNull();
    expect(revoked).toEqual(['refresh-rotated']);
  });

  it('discards a refresh response when the session changed while it was in flight', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(makeAuthResponse('initial'));
    let releaseRefresh: () => void = () => undefined;

    const fetchImpl: FetchLike = jest.fn(async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith('/auth/refresh')) {
        await new Promise<void>((resolve) => {
          releaseRefresh = resolve;
        });
        return jsonResponse(401, { status: 401, code: 'INVALID_TOKEN' });
      }
      if (headers.Authorization === 'Bearer access-initial') {
        return jsonResponse(401, { status: 401, code: 'INVALID_TOKEN' });
      }
      return jsonResponse(200, { ok: true });
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });
    const pending = client.get('/api/v1/me');
    await new Promise((resolve) => setTimeout(resolve, 5));

    // Another account signs in on the same phone before the old refresh answers
    await store.getState().setSession(makeAuthResponse('new-login'));
    releaseRefresh();
    await expect(pending).rejects.toMatchObject({ status: 401, code: 'INVALID_TOKEN' });

    expect(store.getState().status).toBe('authenticated');
    expect(store.getState().refreshToken).toBe('refresh-new-login');
  });

  it('never retries a 401 INVALID_TOKEN request with another account token when the user changed in flight (D-86)', async () => {
    const store = createSessionStore(createMemoryStorage());
    const userASession: AuthResponse = {
      ...makeAuthResponse('user-a'),
      user: {
        ...makeAuthResponse('user-a').user,
        id: '01937c6a-aaaa-7000-8000-000000000001',
      },
    };
    const userBSession: AuthResponse = {
      ...makeAuthResponse('user-b'),
      user: {
        ...makeAuthResponse('user-b').user,
        id: '01937c6a-bbbb-7000-8000-000000000002',
      },
    };
    await store.getState().setSession(userASession);

    const fetchImpl: FetchLike = jest.fn(async () => {
      // While User A's request is in flight, User B signs in on the same phone and A's token gets 401.
      await store.getState().setSession(userBSession);
      return jsonResponse(401, {
        status: 401,
        code: 'INVALID_TOKEN',
        traceId: 'trace-account-switch',
      });
    });

    const client = createApiClient({
      baseUrl: 'https://api.terrun.test',
      fetchImpl,
      store,
    });

    await expect(client.post('/api/v1/activities', { clientId: 'run-a' })).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
    });

    // Must NOT retry the POST with User B's token or touch User B's session.
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(store.getState().user?.id).toBe(userBSession.user.id);
    expect(store.getState().accessToken).toBe('access-user-b');
  });
});
