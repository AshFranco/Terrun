import { createSessionStore, type TokenStorage } from '@/state';

import { createApiClient, type FetchLike } from './client';
import { fetchLeaderboard, leaderboardQueryKey } from './leaderboards';
import { fetchAllNeighborhoods } from './neighborhoods';

const NACO = '6f1c0000-0000-5000-8000-000000000001';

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
      id: '01937c6a-4444-7000-8000-000000000005',
      email: 'jorge@terrun.test',
      displayName: 'Jorge',
      handle: 'jorge',
      isEmailVerified: true,
      role: 'runner',
    },
  });
  return createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });
}

function capture(urls: URL[], body: unknown): FetchLike {
  return async (input) => {
    urls.push(new URL(String(input)));
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
}

const EMPTY_BOARD = {
  metric: 'zones_owned',
  period: 'week',
  scope: 'global',
  ref: null,
  periodStart: null,
  periodEnd: null,
  items: [],
  me: null,
};

describe('leaderboards API (CTZ-45)', () => {
  it('asks for the global ranking without ref', async () => {
    const urls: URL[] = [];
    const client = await makeClient(capture(urls, EMPTY_BOARD));

    await fetchLeaderboard(
      { scope: 'global', ref: null, metric: 'distance_m', period: 'all' },
      client,
    );

    expect(urls[0]!.pathname).toBe('/api/v1/leaderboards');
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      metric: 'distance_m',
      period: 'all',
      scope: 'global',
    });
  });

  it('sends the neighborhood id as ref', async () => {
    const urls: URL[] = [];
    const client = await makeClient(capture(urls, EMPTY_BOARD));

    await fetchLeaderboard(
      { scope: 'neighborhood', ref: NACO, metric: 'zones_conquered', period: 'month' },
      client,
    );

    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      metric: 'zones_conquered',
      period: 'month',
      scope: 'neighborhood',
      ref: NACO,
    });
  });

  it('keys each selection apart so a change never reuses another list', () => {
    expect(
      leaderboardQueryKey({
        scope: 'neighborhood',
        ref: NACO,
        metric: 'zones_owned',
        period: 'week',
      }),
    ).not.toEqual(
      leaderboardQueryKey({ scope: 'global', ref: null, metric: 'zones_owned', period: 'week' }),
    );
  });

  it('lists every neighborhood without bbox, sorted by name', async () => {
    const urls: URL[] = [];
    const feature = (id: string, name: string, slug: string) => ({
      type: 'Feature',
      geometry: { type: 'MultiPolygon', coordinates: [] },
      properties: { id, name, slug, ruler: null },
    });
    const client = await makeClient(
      capture(urls, {
        type: 'FeatureCollection',
        features: [feature('b', 'Piantini', 'piantini'), feature('a', 'Naco', 'naco')],
      }),
    );

    const list = await fetchAllNeighborhoods(client);

    expect(urls[0]!.pathname).toBe('/api/v1/neighborhoods');
    expect(urls[0]!.search).toBe('');
    expect(list.map((item) => item.name)).toEqual(['Naco', 'Piantini']);
    expect(list[0]).toEqual({ id: 'a', name: 'Naco', slug: 'naco', ruler: null });
  });
});
