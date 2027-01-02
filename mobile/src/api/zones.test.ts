import { createSessionStore, type TokenStorage } from '@/state';

import { createApiClient, type FetchLike } from './client';
import { ApiError } from './errors';
import { fetchPublicSettings } from './settings';
import {
  ZONE_EVENTS_LIMIT,
  fetchZoneDetail,
  fetchZoneEvents,
  fetchZonesByBbox,
  isBboxTooLargeError,
  isValidZoneH3,
  zoneDetailQueryKey,
  zoneEventsQueryKey,
  zonesByBboxQueryKey,
} from './zones';

const ZONE_H3 = '894c6b2d1a7ffff';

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

type Captured = { url: string; authorization: string | null };

function capture(into: Captured[], body: unknown): FetchLike {
  return async (input, init) => {
    into.push({
      url: String(input),
      authorization: new Headers(init?.headers).get('authorization'),
    });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
}

describe('zones API helpers (CTZ-44)', () => {
  it('requests GET /zones/{h3} with the Terrun token', async () => {
    const calls: Captured[] = [];
    const client = await makeClient(capture(calls, { h3: ZONE_H3 }));

    await fetchZoneDetail(ZONE_H3, client);

    expect(calls[0]?.url).toBe(`https://api.terrun.test/api/v1/zones/${ZONE_H3}`);
    expect(calls[0]?.authorization).toBe('Bearer jwt-access');
  });

  it('sends the index in lowercase, as the API expects', async () => {
    const calls: Captured[] = [];
    const client = await makeClient(capture(calls, { h3: ZONE_H3 }));

    await fetchZoneDetail(ZONE_H3.toUpperCase(), client);

    expect(calls[0]?.url).toBe(`https://api.terrun.test/api/v1/zones/${ZONE_H3}`);
  });

  it('requests the history with the maximum page, under the zones cache key (CTZ-54)', async () => {
    const calls: Captured[] = [];
    const client = await makeClient(capture(calls, []));

    await fetchZoneEvents(ZONE_H3.toUpperCase(), client);

    expect(calls[0]?.url).toBe(
      `https://api.terrun.test/api/v1/zones/${ZONE_H3}/events?limit=${ZONE_EVENTS_LIMIT}`,
    );
    expect(zoneEventsQueryKey(ZONE_H3)).toEqual(['zones', ZONE_H3, 'events']);
  });

  it('accepts only 15-character hexadecimal H3 indexes from a route', () => {
    expect(isValidZoneH3(ZONE_H3)).toBe(true);
    expect(isValidZoneH3(ZONE_H3.toUpperCase())).toBe(true);
    expect(isValidZoneH3('../me')).toBe(false);
    expect(isValidZoneH3('894c6b2d1a7fff')).toBe(false);
    expect(isValidZoneH3('894c6b2d1a7ffffz')).toBe(false);
    expect(isValidZoneH3(undefined)).toBe(false);
    expect(isValidZoneH3(['894c6b2d1a7ffff'])).toBe(false);
  });

  it('caches each zone under its own key', () => {
    expect(zoneDetailQueryKey(ZONE_H3)).toEqual(['zones', ZONE_H3]);
  });

  it('requests GET /zones?bbox= with the Terrun token and identifies 422 BBOX_TOO_LARGE (CTZ-43)', async () => {
    const calls: Captured[] = [];
    const bbox = '-69.950000,18.460000,-69.930000,18.480000';
    const client = await makeClient(capture(calls, { type: 'FeatureCollection', features: [] }));

    await fetchZonesByBbox(bbox, client);

    expect(calls[0]?.url).toBe(
      `https://api.terrun.test/api/v1/zones?bbox=${encodeURIComponent(bbox)}`,
    );
    expect(calls[0]?.authorization).toBe('Bearer jwt-access');
    expect(zonesByBboxQueryKey(bbox)).toEqual(['zones', 'bbox', bbox]);
    expect(isBboxTooLargeError(new ApiError({ status: 422, code: 'BBOX_TOO_LARGE' }))).toBe(true);
    expect(isBboxTooLargeError(new ApiError({ status: 500, code: 'INTERNAL_ERROR' }))).toBe(false);
    expect(isBboxTooLargeError(new Error('network'))).toBe(false);
  });
});

describe('public settings API helper', () => {
  it('requests GET /settings/public without the Terrun token (public endpoint)', async () => {
    const calls: Captured[] = [];
    const client = await makeClient(capture(calls, { territory: { ownershipWindowDays: 30 } }));

    const settings = await fetchPublicSettings(client);

    expect(calls[0]?.url).toBe('https://api.terrun.test/api/v1/settings/public');
    expect(calls[0]?.authorization).toBeNull();
    expect(settings.territory.ownershipWindowDays).toBe(30);
  });
});
