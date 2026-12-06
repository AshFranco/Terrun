import { createSessionStore, type AuthResponse, type TokenStorage } from '@/state';

import {
  fetchCurrentLegalDocuments,
  loginWithPassword,
  registerAccount,
  requestPasswordReset,
  resendVerificationEmail,
  resetPasswordWithCode,
  verifyEmailCode,
} from './auth';
import { createApiClient, type FetchLike } from './client';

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

const SAMPLE_SESSION: AuthResponse = {
  accessToken: 'access-abc',
  accessTokenExpiresAt: '2026-12-01T12:15:00Z',
  refreshToken: 'refresh-abc',
  refreshTokenExpiresAt: '2026-12-31T12:00:00Z',
  user: {
    id: '01937c6a-3333-7000-8000-000000000003',
    email: 'rowlis@example.test',
    displayName: 'Rowlis',
    handle: 'rowlis',
    isEmailVerified: false,
    role: 'runner',
  },
};

describe('auth API operations', () => {
  it('fetches current legal documents anonymously', async () => {
    const fetchImpl: FetchLike = jest.fn(async (url, init) => {
      expect(url).toBe('https://api.terrun.test/api/v1/legal/current');
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.Authorization).toBeUndefined();
      return new Response(
        JSON.stringify([
          {
            id: '6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01',
            type: 'terms',
            version: '1.0',
            url: 'https://terrun.test/terms',
            effectiveFrom: '2026-11-17T00:00:00Z',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl });
    const docs = await fetchCurrentLegalDocuments(client);

    expect(docs).toHaveLength(1);
    expect(docs[0]?.type).toBe('terms');
  });

  it('registers an account, sends appVersion/device, and stores the returned session', async () => {
    const store = createSessionStore(createMemoryStorage());
    const sentPayloads: Array<Record<string, unknown>> = [];

    const fetchImpl: FetchLike = jest.fn(async (_url, init) => {
      sentPayloads.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify(SAMPLE_SESSION), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });
    await registerAccount(
      {
        email: '  rowlis@example.test ',
        password: 'Strong-Password-2026!',
        displayName: '  Rowlis  ',
        handle: 'rowlis',
        acceptedLegalDocumentIds: ['id-terms', 'id-privacy'],
      },
      client,
      store,
    );

    const sentPayload = sentPayloads[0];
    expect(sentPayload).toMatchObject({
      email: 'rowlis@example.test',
      displayName: 'Rowlis',
      handle: 'rowlis',
      acceptedLegalDocumentIds: ['id-terms', 'id-privacy'],
    });
    expect(typeof sentPayload?.appVersion).toBe('string');
    expect(typeof sentPayload?.device).toBe('string');
    expect(store.getState().status).toBe('authenticated');
    expect(store.getState().accessToken).toBe('access-abc');
  });

  it('logs in, verifies email code marking session verified, and resends verification', async () => {
    const store = createSessionStore(createMemoryStorage());
    const seenPaths: string[] = [];

    const fetchImpl: FetchLike = jest.fn(async (url) => {
      seenPaths.push(url);
      if (url.endsWith('/api/v1/auth/login')) {
        return new Response(JSON.stringify(SAMPLE_SESSION), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/verify-email')) {
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 202 });
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });

    await loginWithPassword(
      { email: 'rowlis@example.test', password: 'Strong-Password-2026!' },
      client,
      store,
    );
    expect(store.getState().user?.isEmailVerified).toBe(false);

    await verifyEmailCode({ email: 'rowlis@example.test', code: '123456' }, client, store);
    expect(store.getState().user?.isEmailVerified).toBe(true);

    await resendVerificationEmail({ email: 'rowlis@example.test' }, client);
    expect(seenPaths).toEqual([
      'https://api.terrun.test/api/v1/auth/login',
      'https://api.terrun.test/api/v1/auth/verify-email',
      'https://api.terrun.test/api/v1/auth/resend-verification',
    ]);
  });

  it('requests password reset and resets password anonymously while clearing any residual session', async () => {
    const store = createSessionStore(createMemoryStorage());
    await store.getState().setSession(SAMPLE_SESSION);

    const calls: Array<{
      url: string;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    }> = [];

    const fetchImpl: FetchLike = jest.fn(async (url, init) => {
      calls.push({
        url,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(null, {
        status: url.endsWith('/forgot-password') ? 202 : 204,
      });
    });

    const client = createApiClient({ baseUrl: 'https://api.terrun.test', fetchImpl, store });

    await requestPasswordReset({ email: '  rowlis@example.test  ' }, client);
    await resetPasswordWithCode(
      {
        email: '  rowlis@example.test ',
        code: ' 482910 ',
        newPassword: '  Exact-Spaces-Preserved-2026!  ',
      },
      client,
      store,
    );

    expect(calls[0]?.url).toBe('https://api.terrun.test/api/v1/auth/forgot-password');
    expect(calls[0]?.headers.Authorization).toBeUndefined();
    expect(calls[0]?.body).toEqual({ email: 'rowlis@example.test' });

    expect(calls[1]?.url).toBe('https://api.terrun.test/api/v1/auth/reset-password');
    expect(calls[1]?.headers.Authorization).toBeUndefined();
    expect(calls[1]?.body).toEqual({
      email: 'rowlis@example.test',
      code: '482910',
      newPassword: '  Exact-Spaces-Preserved-2026!  ',
    });

    expect(store.getState().status).toBe('unauthenticated');
    expect(store.getState().accessToken).toBeNull();
  });
});
