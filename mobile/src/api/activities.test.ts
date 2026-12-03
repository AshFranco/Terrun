import { createApiClient, type FetchLike } from './client';
import {
  ACTIVITY_PAGE_SIZE,
  deleteActivity,
  fetchActivity,
  fetchActivityRoute,
  fetchActivitySplits,
  fetchMyActivities,
  isValidActivityId,
  updateActivity,
} from './activities';
import { createSessionStore, type TokenStorage } from '@/state';

const ACTIVITY_ID = '3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01';

function createMemoryStorage(): TokenStorage {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (key) => store.get(key) ?? null,
    setItemAsync: async (key, value) => {
      store.set(key, value);
    },
    deleteItemAsync: async (key) => {
      store.delete(key);
    },
  };
}

async function makeClient(fetchImpl: FetchLike) {
  const store = createSessionStore(createMemoryStorage());
  await store.getState().setSession({
    accessToken: 'jwt-access',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'jwt-refresh',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: 'corredor@terrun.test',
      displayName: 'Rowlis',
      handle: 'rowlis',
      isEmailVerified: true,
      role: 'runner',
    },
  });
  return createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });
}

describe('activities API helpers (CTZ-35)', () => {
  it('requests GET /me/activities with filters, page size and cursor, skipping unset ones', async () => {
    const urls: string[] = [];
    const client = await makeClient(async (input) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 });
    });

    await fetchMyActivities({}, undefined, client);
    await fetchMyActivities(
      { type: 'walk', from: '2026-12-01T04:00:00.000Z', to: '2026-12-03T04:00:00.000Z' },
      'abc123',
      client,
    );

    expect(urls[0]).toBe(
      `https://api.terrun.test/api/v1/me/activities?limit=${ACTIVITY_PAGE_SIZE}`,
    );
    const second = new URL(urls[1]!);
    expect(second.searchParams.get('type')).toBe('walk');
    expect(second.searchParams.get('from')).toBe('2026-12-01T04:00:00.000Z');
    expect(second.searchParams.get('to')).toBe('2026-12-03T04:00:00.000Z');
    expect(second.searchParams.get('cursor')).toBe('abc123');
    expect(second.searchParams.get('limit')).toBe(String(ACTIVITY_PAGE_SIZE));
  });

  it('calls detail, splits, route, PATCH and DELETE under /activities/{id} with the Terrun token', async () => {
    const calls: Array<{ method: string; url: string; body: string | null; auth: string }> = [];
    const client = await makeClient(async (input, init) => {
      calls.push({
        method: init?.method ?? 'GET',
        url: String(input),
        body: typeof init?.body === 'string' ? init.body : null,
        auth: new Headers(init?.headers).get('authorization') ?? '',
      });
      return init?.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify([]), { status: 200 });
    });

    await fetchActivity(ACTIVITY_ID, client);
    await fetchActivitySplits(ACTIVITY_ID, client);
    await fetchActivityRoute(ACTIVITY_ID, client);
    await updateActivity(ACTIVITY_ID, { title: null, visibility: 'private' }, client);
    await deleteActivity(ACTIVITY_ID, client);

    const base = `https://api.terrun.test/api/v1/activities/${ACTIVITY_ID}`;
    expect(calls.map((call) => [call.method, call.url])).toEqual([
      ['GET', base],
      ['GET', `${base}/splits`],
      ['GET', `${base}/route`],
      ['PATCH', base],
      ['DELETE', base],
    ]);
    expect(calls[3]!.body).toBe(JSON.stringify({ title: null, visibility: 'private' }));
    expect(calls.every((call) => call.auth === 'Bearer jwt-access')).toBe(true);
  });

  it('percent-encodes the id so a crafted value cannot change the request path', async () => {
    const urls: string[] = [];
    const client = await makeClient(async (input) => {
      urls.push(String(input));
      return new Response(JSON.stringify({}), { status: 200 });
    });

    await fetchActivity('../me/xp?x=1', client);

    expect(urls[0]).toBe('https://api.terrun.test/api/v1/activities/..%2Fme%2Fxp%3Fx%3D1');
  });

  it('accepts only well-formed UUIDs as route ids', () => {
    expect(isValidActivityId(ACTIVITY_ID)).toBe(true);
    expect(isValidActivityId(ACTIVITY_ID.toUpperCase())).toBe(true);

    for (const bad of [
      undefined,
      '',
      'abc',
      '../me',
      `${ACTIVITY_ID}/edit`,
      `${ACTIVITY_ID}?x=1`,
    ]) {
      expect(isValidActivityId(bad)).toBe(false);
    }
  });
});
