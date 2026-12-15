import { createApiClient, type FetchLike } from './client';
import { ApiError, NetworkError } from './errors';
import {
  deleteMyProfilePhoto,
  fetchMe,
  fetchMySummary,
  fetchMyTerritory,
  fetchMyXp,
  updateMyProfile,
  uploadMyProfilePhoto,
  type MeResponse,
  type PhotoUploadUrlResponse,
  type SummaryResponse,
  type TerritorySummaryResponse,
  type XpResponse,
} from './profile';
import { createSessionStore, type TokenStorage } from '@/state';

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

function makeMeResponse(photoUrl: string | null = null): MeResponse {
  return {
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: 'corredor@terrun.test',
      isEmailVerified: true,
      role: 'runner',
      createdAt: '2026-11-20T12:00:00Z',
    },
    profile: {
      displayName: 'Rowlis Trinidad',
      handle: 'rowlis.run',
      photoUrl,
      bio: 'Corredor en Piantini',
      city: 'Santo Domingo',
      country: 'DO',
      birthDate: '2001-05-14',
      sex: 'male',
      weightKg: 70.5,
      heightCm: 175,
      isPrivate: false,
      updatedAt: '2026-11-30T12:00:00Z',
    },
    preferences: {
      units: 'metric',
      defaultVisibility: 'public',
      isAutoPauseEnabled: true,
      isVoiceCuesEnabled: false,
      voiceCueIntervalKm: 1,
      notifyZoneStolen: true,
      notifyKudos: true,
      notifyComments: true,
      notifyFollowers: true,
      notifyChallenges: true,
    },
    stats: {
      totalDistanceM: 42195,
      totalTimeS: 12600,
      totalActivities: 8,
      zonesConquered: 14,
      zonesOwned: 5,
      totalSteals: 2,
      totalXp: 1450,
      level: 4,
      currentStreakWeeks: 3,
      longestStreakWeeks: 4,
      lastActivityAt: '2026-11-29T11:00:00Z',
    },
  };
}

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body !== undefined ? JSON.stringify(body) : null, {
    status,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
  });
}

describe('profile API helpers (CTZ-24)', () => {
  async function makeAuthenticatedClient(fetchImpl: FetchLike) {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession({
      accessToken: 'jwt-access-1',
      accessTokenExpiresAt: '2026-12-01T12:15:00Z',
      refreshToken: 'jwt-refresh-1',
      refreshTokenExpiresAt: '2026-12-31T12:00:00Z',
      user: {
        id: '01937c6a-4444-7000-8000-000000000004',
        email: 'corredor@terrun.test',
        displayName: 'Rowlis Trinidad',
        handle: 'rowlis.run',
        isEmailVerified: true,
        role: 'runner',
      },
    });

    return createApiClient({
      baseUrl: 'https://terrun-api-qa.onrender.com',
      fetchImpl,
      store,
    });
  }

  it('fetches GET /api/v1/me and patches /api/v1/me/profile with RFC 7396 payload', async () => {
    const calls: Array<{ url: string; method: string; body: string | null }> = [];
    const client = await makeAuthenticatedClient(async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? init.body : null,
      });
      return jsonResponse(200, makeMeResponse());
    });

    const me = await fetchMe(client);
    expect(me.profile.handle).toBe('rowlis.run');

    await updateMyProfile({ city: 'Santiago', bio: null }, client);

    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      url: 'https://terrun-api-qa.onrender.com/api/v1/me',
      method: 'GET',
    });
    expect(calls[1]).toMatchObject({
      url: 'https://terrun-api-qa.onrender.com/api/v1/me/profile',
      method: 'PATCH',
      body: JSON.stringify({ city: 'Santiago', bio: null }),
    });
  });

  it('executes 3-step R2 presigned upload without leaking JWT to R2 and confirms key', async () => {
    const presignedResponse: PhotoUploadUrlResponse = {
      uploadUrl: 'https://r2.cloudflarestorage.example/terrun-avatars/avatars/u1/pic.jpg?sig=abc',
      method: 'PUT',
      headers: { 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD' },
      key: 'avatars/01937c6a-4444-7000-8000-000000000004/pic.jpg',
      expiresAt: '2026-11-30T12:05:00Z',
    };

    const apiCalls: Array<{ url: string; method: string; body: string | null }> = [];
    const client = await makeAuthenticatedClient(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      apiCalls.push({
        url,
        method,
        body: typeof init?.body === 'string' ? init.body : null,
      });

      if (url.endsWith('/api/v1/me/photo/upload-url')) {
        return jsonResponse(200, presignedResponse);
      }
      return jsonResponse(
        200,
        makeMeResponse(
          'https://cdn.terrun.test/avatars/01937c6a-4444-7000-8000-000000000004/pic.jpg',
        ),
      );
    });

    const bucketCalls: Array<{
      url: string;
      method: string;
      headers: Record<string, string>;
      byteLength: number;
    }> = [];

    const bucketFetch: FetchLike = async (input, init) => {
      const headers = new Headers(init?.headers);
      const headerMap: Record<string, string> = {};
      headers.forEach((v, k) => {
        headerMap[k.toLowerCase()] = v;
      });
      const rawBody = init?.body as ArrayBuffer;
      bucketCalls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        headers: headerMap,
        byteLength: rawBody.byteLength,
      });
      return new Response(null, { status: 200 });
    };

    const photoBytes = new Uint8Array(160).buffer;
    const updated = await uploadMyProfilePhoto(
      {
        bytes: photoBytes,
        contentType: 'image/jpeg',
        uri: 'file:///cache/resized-512.jpg',
      },
      client,
      bucketFetch,
    );

    expect(updated.profile.photoUrl).toContain('/pic.jpg');
    expect(apiCalls).toEqual([
      {
        url: 'https://terrun-api-qa.onrender.com/api/v1/me/photo/upload-url',
        method: 'POST',
        body: JSON.stringify({ contentType: 'image/jpeg', sizeBytes: 160 }),
      },
      {
        url: 'https://terrun-api-qa.onrender.com/api/v1/me/photo',
        method: 'PUT',
        body: JSON.stringify({ key: presignedResponse.key }),
      },
    ]);

    expect(bucketCalls).toHaveLength(1);
    expect(bucketCalls[0]!.url).toBe(presignedResponse.uploadUrl);
    expect(bucketCalls[0]!.method).toBe('PUT');
    expect(bucketCalls[0]!.byteLength).toBe(160);
    expect(bucketCalls[0]!.headers['content-type']).toBe('image/jpeg');
    expect(bucketCalls[0]!.headers['x-amz-content-sha256']).toBe('UNSIGNED-PAYLOAD');
    expect(bucketCalls[0]!.headers.authorization).toBeUndefined();
  });

  it('maps R2 bucket failures to ApiError or NetworkError and supports DELETE /api/v1/me/photo', async () => {
    const presignedResponse: PhotoUploadUrlResponse = {
      uploadUrl: 'https://r2.cloudflarestorage.example/terrun-avatars/avatars/u1/pic.jpg',
      method: 'PUT',
      headers: {},
      key: 'avatars/u1/pic.jpg',
      expiresAt: '2026-11-30T12:05:00Z',
    };

    let deleteCalled = false;
    const client = await makeAuthenticatedClient(async (input, init) => {
      if (String(input).endsWith('/api/v1/me/photo') && init?.method === 'DELETE') {
        deleteCalled = true;
        return new Response(null, { status: 204 });
      }
      return jsonResponse(200, presignedResponse);
    });

    await expect(
      uploadMyProfilePhoto(
        { bytes: new Uint8Array(32).buffer, contentType: 'image/jpeg', uri: 'file:///a.jpg' },
        client,
        async () => new Response(null, { status: 503 }),
      ),
    ).rejects.toMatchObject<Partial<ApiError>>({
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
    });

    await expect(
      uploadMyProfilePhoto(
        { bytes: new Uint8Array(32).buffer, contentType: 'image/jpeg', uri: 'file:///a.jpg' },
        client,
        async () => {
          throw new TypeError('Failed to fetch');
        },
      ),
    ).rejects.toBeInstanceOf(NetworkError);

    await deleteMyProfilePhoto(client);
    expect(deleteCalled).toBe(true);
  });

  it('rejects non-HTTPS presigned uploadUrl and strips injected auth/cookie headers', async () => {
    let uploadUrlReturned = 'http://r2.cloudflarestorage.example/terrun-avatars/u1/pic.jpg';

    const client = await makeAuthenticatedClient(async (input) => {
      if (String(input).endsWith('/api/v1/me/photo/upload-url')) {
        return jsonResponse(200, {
          uploadUrl: uploadUrlReturned,
          method: 'PUT',
          headers: {
            Authorization: 'Bearer attacker-injected',
            Cookie: 'session=secret',
            'x-amz-content-sha256': 'UNSIGNED-PAYLOAD',
          },
          key: 'avatars/u1/pic.jpg',
          expiresAt: '2026-12-02T12:05:00Z',
        } satisfies PhotoUploadUrlResponse);
      }
      return jsonResponse(200, makeMeResponse('https://cdn.terrun.test/avatars/u1/pic.jpg'));
    });

    const bucketFetch = jest.fn(async () => new Response(null, { status: 200 }));

    // Cleartext http:// uploadUrl must be blocked before calling bucketFetch
    await expect(
      uploadMyProfilePhoto(
        { bytes: new Uint8Array(64).buffer, contentType: 'image/jpeg', uri: 'file:///a.jpg' },
        client,
        bucketFetch,
      ),
    ).rejects.toMatchObject<Partial<ApiError>>({
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
    });
    expect(bucketFetch).not.toHaveBeenCalled();

    // Local file:// uploadUrl must also be blocked
    uploadUrlReturned = 'file:///etc/passwd';
    await expect(
      uploadMyProfilePhoto(
        { bytes: new Uint8Array(64).buffer, contentType: 'image/jpeg', uri: 'file:///a.jpg' },
        client,
        bucketFetch,
      ),
    ).rejects.toMatchObject<Partial<ApiError>>({
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
    });
    expect(bucketFetch).not.toHaveBeenCalled();

    // Valid https:// uploadUrl proceeds while stripping Authorization and Cookie headers
    uploadUrlReturned = 'https://r2.cloudflarestorage.example/terrun-avatars/u1/pic.jpg';
    const capturedHeaders: Array<Record<string, string>> = [];
    const inspectingBucketFetch: FetchLike = async (_input, init) => {
      const headers = new Headers(init?.headers);
      const map: Record<string, string> = {};
      headers.forEach((v, k) => {
        map[k.toLowerCase()] = v;
      });
      capturedHeaders.push(map);
      return new Response(null, { status: 200 });
    };

    await uploadMyProfilePhoto(
      { bytes: new Uint8Array(64).buffer, contentType: 'image/jpeg', uri: 'file:///a.jpg' },
      client,
      inspectingBucketFetch,
    );

    expect(capturedHeaders).toHaveLength(1);
    expect(capturedHeaders[0]!.authorization).toBeUndefined();
    expect(capturedHeaders[0]!.cookie).toBeUndefined();
    expect(capturedHeaders[0]!['x-amz-content-sha256']).toBe('UNSIGNED-PAYLOAD');
  });

  it('fetches GET /api/v1/me/summary?period=... and GET /api/v1/me/territory (CTZ-36)', async () => {
    const summaryFixture: SummaryResponse = {
      period: 'month',
      current: {
        from: '2026-11-01T04:00:00Z',
        to: '2026-12-01T04:00:00Z',
        activities: 6,
        distanceM: 32500,
        movingTimeS: 9900,
        elevationGainM: 180,
        calories: 2100,
        avgPaceSPerKm: 305,
      },
      previous: {
        from: '2026-10-01T04:00:00Z',
        to: '2026-11-01T04:00:00Z',
        activities: 4,
        distanceM: 20000,
        movingTimeS: 6200,
        elevationGainM: 110,
        calories: 1300,
        avgPaceSPerKm: 310,
      },
    };
    const territoryFixture: TerritorySummaryResponse = {
      zonesConquered: 14,
      zonesInProgress: 3,
      zonesOwned: 5,
      zonesAtRisk: 1,
    };

    const urls: string[] = [];
    const client = await makeAuthenticatedClient(async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('/api/v1/me/summary')) {
        return jsonResponse(200, summaryFixture);
      }
      return jsonResponse(200, territoryFixture);
    });

    const summary = await fetchMySummary('month', client);
    const territory = await fetchMyTerritory(client);

    expect(summary.period).toBe('month');
    expect(summary.current.distanceM).toBe(32500);
    expect(territory.zonesInProgress).toBe(3);
    expect(urls).toEqual([
      'https://terrun-api-qa.onrender.com/api/v1/me/summary?period=month',
      'https://terrun-api-qa.onrender.com/api/v1/me/territory',
    ]);
  });

  it('fetches GET /api/v1/me/xp with limit and cursor query params', async () => {
    const xpFixture: XpResponse = {
      totalXp: 350,
      level: 2,
      currentLevelXp: 100,
      nextLevelXp: 500,
      items: [
        {
          reason: 'conquest',
          amount: 50,
          activityId: '01937c6a-1111-7000-8000-000000000001',
          createdAt: '2026-12-10T10:00:00Z',
        },
      ],
      nextCursor: '42',
    };

    const urls: string[] = [];
    const client = await makeAuthenticatedClient(async (input) => {
      urls.push(String(input));
      return jsonResponse(200, xpFixture);
    });

    const result = await fetchMyXp({ limit: 5, cursor: 99 }, client);

    expect(result.level).toBe(2);
    expect(result.nextCursor).toBe('42');
    expect(urls).toEqual(['https://terrun-api-qa.onrender.com/api/v1/me/xp?limit=5&cursor=99']);
  });
});
