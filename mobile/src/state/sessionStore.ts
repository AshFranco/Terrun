import * as SecureStore from 'expo-secure-store';
import { createStore, useStore } from 'zustand';

import type { components } from '@/api/schema';

export type AuthResponse = components['schemas']['AuthResponse'];
export type AuthUser = components['schemas']['AuthUserResponse'];

export type SessionStatus = 'hydrating' | 'authenticated' | 'unauthenticated';
export type SignOutReason = 'none' | 'expired' | 'manual';

export type TokenStorage = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

const STORAGE_KEYS = {
  accessToken: 'terrun.access_token',
  refreshToken: 'terrun.refresh_token',
  metadata: 'terrun.session_meta',
} as const;

type StoredSessionMetadata = {
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
};

export type SessionSnapshot = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
};

export type SessionState = {
  status: SessionStatus;
  lastSignOutReason: SignOutReason;
  accessToken: string | null;
  accessTokenExpiresAt: string | null;
  refreshToken: string | null;
  refreshTokenExpiresAt: string | null;
  user: AuthUser | null;
  hydrate: () => Promise<void>;
  setSession: (session: AuthResponse) => Promise<void>;
  clearSession: (reason?: SignOutReason) => Promise<void>;
  markEmailVerified: () => Promise<void>;
};

const defaultSecureStorage: TokenStorage = {
  getItemAsync: (key) => SecureStore.getItemAsync(key),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
};

function isValidUser(value: unknown): value is AuthUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.email === 'string' &&
    typeof record.displayName === 'string' &&
    typeof record.handle === 'string' &&
    typeof record.isEmailVerified === 'boolean' &&
    typeof record.role === 'string'
  );
}

function parseMetadata(raw: string | null): StoredSessionMetadata | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    if (
      typeof record.accessTokenExpiresAt !== 'string' ||
      typeof record.refreshTokenExpiresAt !== 'string' ||
      !isValidUser(record.user)
    ) {
      return null;
    }

    return {
      accessTokenExpiresAt: record.accessTokenExpiresAt,
      refreshTokenExpiresAt: record.refreshTokenExpiresAt,
      user: record.user,
    };
  } catch {
    return null;
  }
}

function isExpiredTimestamp(isoTimestamp: string, nowMs: number): boolean {
  const expiresAtMs = Date.parse(isoTimestamp);
  return Number.isNaN(expiresAtMs) || expiresAtMs <= nowMs;
}

export function createSessionStore(
  storage: TokenStorage = defaultSecureStorage,
  clock: () => number = Date.now,
) {
  let hydrationPromise: Promise<void> | null = null;
  // Monotonic counter prevents an in-flight hydration from overwriting a newer login or logout
  let mutationVersion = 0;

  async function deleteAllKeys(): Promise<void> {
    await Promise.all([
      storage.deleteItemAsync(STORAGE_KEYS.accessToken),
      storage.deleteItemAsync(STORAGE_KEYS.refreshToken),
      storage.deleteItemAsync(STORAGE_KEYS.metadata),
    ]);
  }

  async function writeSnapshot(snapshot: SessionSnapshot): Promise<void> {
    const metadata: StoredSessionMetadata = {
      accessTokenExpiresAt: snapshot.accessTokenExpiresAt,
      refreshTokenExpiresAt: snapshot.refreshTokenExpiresAt,
      user: snapshot.user,
    };

    await Promise.all([
      storage.setItemAsync(STORAGE_KEYS.accessToken, snapshot.accessToken),
      storage.setItemAsync(STORAGE_KEYS.refreshToken, snapshot.refreshToken),
      storage.setItemAsync(STORAGE_KEYS.metadata, JSON.stringify(metadata)),
    ]);
  }

  return createStore<SessionState>((set, get) => ({
    status: 'hydrating',
    lastSignOutReason: 'none',
    accessToken: null,
    accessTokenExpiresAt: null,
    refreshToken: null,
    refreshTokenExpiresAt: null,
    user: null,

    hydrate: () => {
      if (hydrationPromise) {
        return hydrationPromise;
      }

      const startVersion = mutationVersion;
      hydrationPromise = (async () => {
        try {
          const [accessToken, refreshToken, rawMetadata] = await Promise.all([
            storage.getItemAsync(STORAGE_KEYS.accessToken),
            storage.getItemAsync(STORAGE_KEYS.refreshToken),
            storage.getItemAsync(STORAGE_KEYS.metadata),
          ]);

          if (mutationVersion !== startVersion) {
            return;
          }

          const metadata = parseMetadata(rawMetadata);
          const hasStoredCredentials = Boolean(accessToken || refreshToken || rawMetadata);
          if (
            !accessToken ||
            !refreshToken ||
            !metadata ||
            isExpiredTimestamp(metadata.refreshTokenExpiresAt, clock())
          ) {
            await deleteAllKeys();
            if (mutationVersion === startVersion) {
              set({
                status: 'unauthenticated',
                lastSignOutReason: hasStoredCredentials ? 'expired' : 'none',
                accessToken: null,
                accessTokenExpiresAt: null,
                refreshToken: null,
                refreshTokenExpiresAt: null,
                user: null,
              });
            }
            return;
          }

          set({
            status: 'authenticated',
            lastSignOutReason: 'none',
            accessToken,
            accessTokenExpiresAt: metadata.accessTokenExpiresAt,
            refreshToken,
            refreshTokenExpiresAt: metadata.refreshTokenExpiresAt,
            user: metadata.user,
          });
        } catch {
          if (mutationVersion === startVersion) {
            set({
              status: 'unauthenticated',
              lastSignOutReason: 'none',
              accessToken: null,
              accessTokenExpiresAt: null,
              refreshToken: null,
              refreshTokenExpiresAt: null,
              user: null,
            });
          }
        } finally {
          hydrationPromise = null;
        }
      })();

      return hydrationPromise;
    },

    setSession: async (session: AuthResponse) => {
      mutationVersion += 1;
      await writeSnapshot(session);
      set({
        status: 'authenticated',
        lastSignOutReason: 'none',
        accessToken: session.accessToken,
        accessTokenExpiresAt: session.accessTokenExpiresAt,
        refreshToken: session.refreshToken,
        refreshTokenExpiresAt: session.refreshTokenExpiresAt,
        user: session.user,
      });
    },

    clearSession: async (reason: SignOutReason = 'manual') => {
      mutationVersion += 1;
      set({
        status: 'unauthenticated',
        lastSignOutReason: reason,
        accessToken: null,
        accessTokenExpiresAt: null,
        refreshToken: null,
        refreshTokenExpiresAt: null,
        user: null,
      });
      try {
        await deleteAllKeys();
      } catch {
        // In-memory session is already cleared so navigation immediately exits protected screens
      }
    },

    markEmailVerified: async () => {
      const current = get();
      if (
        current.status !== 'authenticated' ||
        !current.user ||
        !current.accessToken ||
        !current.refreshToken ||
        !current.accessTokenExpiresAt ||
        !current.refreshTokenExpiresAt
      ) {
        return;
      }

      mutationVersion += 1;
      const updatedUser: AuthUser = { ...current.user, isEmailVerified: true };
      await writeSnapshot({
        accessToken: current.accessToken,
        accessTokenExpiresAt: current.accessTokenExpiresAt,
        refreshToken: current.refreshToken,
        refreshTokenExpiresAt: current.refreshTokenExpiresAt,
        user: updatedUser,
      });
      set({ user: updatedUser });
    },
  }));
}

export type SessionStore = ReturnType<typeof createSessionStore>;

export const sessionStore = createSessionStore();

export function useSessionStore<T>(selector: (state: SessionState) => T): T {
  return useStore(sessionStore, selector);
}
