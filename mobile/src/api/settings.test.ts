import { createSessionStore, type TokenStorage } from '@/state';

import { createApiClient, type FetchLike } from './client';
import { fetchPublicSettings } from './settings';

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

const SETTINGS = {
  territory: { zoneResolution: 9, conquestThreshold: 5, ownershipWindowDays: 30 },
  activity: {
    maxPoints: 20000,
    maxDurationH: 6,
    autoPauseSpeedMps: 0.5,
    autoPauseDelayS: 10,
    autoResumeSpeedMps: 1,
  },
  xp: { levelCurve: { base: 100, exponent: 1.5 } },
  privacy: { routeTrimM: 200 },
};

describe('public settings API (CTZ-45)', () => {
  it('reads the game parameters without a session token', async () => {
    const requests: { url: URL; headers: Headers }[] = [];
    const fetchImpl: FetchLike = async (input, init) => {
      requests.push({ url: new URL(String(input)), headers: new Headers(init?.headers) });
      return new Response(JSON.stringify(SETTINGS), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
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
    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });

    const settings = await fetchPublicSettings(client);

    expect(requests[0]!.url.pathname).toBe('/api/v1/settings/public');
    expect(requests[0]!.headers.get('authorization')).toBeNull();
    expect(settings.territory.conquestThreshold).toBe(5);
    expect(settings.territory.ownershipWindowDays).toBe(30);
  });
});
