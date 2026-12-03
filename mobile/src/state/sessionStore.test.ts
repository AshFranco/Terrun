import { createSessionStore, type AuthResponse, type TokenStorage } from './sessionStore';

function createMemoryTokenStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  const storage: TokenStorage = {
    getItemAsync: jest.fn(async (key: string) => map.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      map.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      map.delete(key);
    }),
  };

  return { map, storage };
}

function createSampleSession(overrides: Partial<AuthResponse> = {}): AuthResponse {
  return {
    accessToken: 'access-token-1',
    accessTokenExpiresAt: '2026-12-01T12:15:00Z',
    refreshToken: 'refresh-token-1',
    refreshTokenExpiresAt: '2026-12-30T12:00:00Z',
    user: {
      id: '01937c6a-1111-7000-8000-000000000001',
      email: 'rowlis@example.test',
      displayName: 'Rowlis',
      handle: 'rowlis',
      isEmailVerified: false,
      role: 'runner',
    },
    ...overrides,
  };
}

describe('sessionStore', () => {
  const fixedNow = Date.parse('2026-12-01T12:00:00Z');

  it('transitions to unauthenticated with reason none when SecureStore is empty', async () => {
    const { storage } = createMemoryTokenStorage();
    const store = createSessionStore(storage, () => fixedNow);

    expect(store.getState().status).toBe('hydrating');
    await store.getState().hydrate();

    expect(store.getState().status).toBe('unauthenticated');
    expect(store.getState().lastSignOutReason).toBe('none');
    expect(store.getState().accessToken).toBeNull();
  });

  it('persists a session in SecureStore and hydrates it into authenticated state', async () => {
    const { storage } = createMemoryTokenStorage();
    const firstInstance = createSessionStore(storage, () => fixedNow);
    const sample = createSampleSession();

    await firstInstance.getState().setSession(sample);

    const secondInstance = createSessionStore(storage, () => fixedNow);
    await secondInstance.getState().hydrate();

    expect(secondInstance.getState().status).toBe('authenticated');
    expect(secondInstance.getState().accessToken).toBe('access-token-1');
    expect(secondInstance.getState().refreshToken).toBe('refresh-token-1');
    expect(secondInstance.getState().user?.handle).toBe('rowlis');
  });

  it('clears expired refresh tokens during hydration and records reason expired', async () => {
    const { map, storage } = createMemoryTokenStorage();
    const writer = createSessionStore(storage, () => fixedNow);
    await writer
      .getState()
      .setSession(createSampleSession({ refreshTokenExpiresAt: '2026-11-30T23:59:59Z' }));

    const reader = createSessionStore(storage, () => fixedNow);
    await reader.getState().hydrate();

    expect(reader.getState().status).toBe('unauthenticated');
    expect(reader.getState().lastSignOutReason).toBe('expired');
    expect(map.size).toBe(0);
  });

  it('does not let an in-flight hydration overwrite a newer login', async () => {
    const pendingResolvers: Array<(value: string | null) => void> = [];
    const slowStorage: TokenStorage = {
      getItemAsync: () =>
        new Promise((resolve) => {
          pendingResolvers.push(resolve);
        }),
      setItemAsync: jest.fn(async () => undefined),
      deleteItemAsync: jest.fn(async () => undefined),
    };
    const store = createSessionStore(slowStorage, () => fixedNow);

    const pendingHydrate = store.getState().hydrate();
    await store.getState().setSession(createSampleSession({ accessToken: 'fresh-login-token' }));
    for (const resolve of pendingResolvers) {
      resolve(null);
    }
    await pendingHydrate;

    expect(store.getState().status).toBe('authenticated');
    expect(store.getState().accessToken).toBe('fresh-login-token');
  });

  it('marks the current user email as verified and persists the updated snapshot', async () => {
    const { storage } = createMemoryTokenStorage();
    const store = createSessionStore(storage, () => fixedNow);
    await store.getState().setSession(createSampleSession());

    await store.getState().markEmailVerified();

    expect(store.getState().user?.isEmailVerified).toBe(true);
    const rehydrated = createSessionStore(storage, () => fixedNow);
    await rehydrated.getState().hydrate();
    expect(rehydrated.getState().user?.isEmailVerified).toBe(true);
  });
});
