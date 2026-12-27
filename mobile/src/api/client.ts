import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { sessionStore, type AuthResponse, type SessionStore, type SignOutReason } from '@/state';

import { ApiError, NetworkError, parseApiProblem } from './errors';
import { queryClient } from './queryClient';
import type { components } from './schema';

export const DEFAULT_API_BASE_URL = 'https://terrun-api-qa.onrender.com';

type LogoutRequest = components['schemas']['LogoutRequest'];
type RefreshRequest = components['schemas']['RefreshRequest'];

export type QueryParamValue = string | number | boolean | null | undefined;
export type QueryParams = Readonly<Record<string, QueryParamValue>>;

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: QueryParams;
  body?: unknown;
  headers?: Readonly<Record<string, string>>;
  /** Defaults to `true`. Set to `false` on public `/auth/*`, `/legal/*` and `/settings/public` endpoints. */
  auth?: boolean;
  signal?: AbortSignal;
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type ApiClientConfig = {
  baseUrl?: string;
  fetchImpl?: FetchLike;
  store?: SessionStore;
  deviceLabel?: string;
  onSessionCleared?: () => void;
};

export function resolveApiBaseUrl(configuredUrl?: string): string {
  const raw = configuredUrl ?? process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_BASE_URL;
  return raw.trim().replace(/\/+$/, '');
}

export function getAppVersion(): string {
  return Constants.expoConfig?.version ?? '0.1.0';
}

export function getDefaultDeviceLabel(): string {
  return `${Platform.OS} ${String(Platform.Version)}`;
}

function buildUrl(baseUrl: string, path: string, query?: QueryParams): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;
  if (!query) {
    return url;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      searchParams.append(key, String(value));
    }
  }

  const queryString = searchParams.toString();
  return queryString.length > 0 ? `${url}?${queryString}` : url;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

async function parseJsonSafely(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim().length === 0) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function shouldInvalidateOnRefreshFailure(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 400 || error.status === 401 || error.status === 403;
  }

  return false;
}

/**
 * Typed HTTP client for the Terrun API (`CTZ-22`, `LLD §3.1`, `§3.4`, `§7.1`).
 * Guarantees single-flight token rotation on `401 INVALID_TOKEN` so concurrent requests never
 * reuse a rotated refresh token.
 */
export function createApiClient(config: ApiClientConfig = {}) {
  const baseUrl = resolveApiBaseUrl(config.baseUrl);
  const fetchImpl: FetchLike = config.fetchImpl ?? ((input, init) => fetch(input, init));
  const store = config.store ?? sessionStore;
  const deviceLabel = config.deviceLabel ?? getDefaultDeviceLabel();
  const onSessionCleared = config.onSessionCleared;

  let refreshInFlight: Promise<string> | null = null;

  async function clearInvalidSession(reason: SignOutReason = 'expired'): Promise<void> {
    await store.getState().clearSession(reason);
    onSessionCleared?.();
  }

  async function executeFetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(url, init);
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      throw new NetworkError(error);
    }
  }

  async function performRefresh(): Promise<string> {
    if (refreshInFlight) {
      return refreshInFlight;
    }

    refreshInFlight = (async () => {
      try {
        const currentRefreshToken = store.getState().refreshToken;
        if (!currentRefreshToken) {
          await clearInvalidSession();
          throw new ApiError({ status: 401, code: 'INVALID_TOKEN' });
        }

        const refreshPayload: RefreshRequest = {
          refreshToken: currentRefreshToken,
          device: deviceLabel,
        };

        let refreshed: AuthResponse;
        try {
          refreshed = await sendRequest<AuthResponse>(
            '/api/v1/auth/refresh',
            { method: 'POST', body: refreshPayload, auth: false },
            true,
          );
        } catch (error) {
          // Only the session that sent this refresh is cleared: a newer login must survive it
          if (
            shouldInvalidateOnRefreshFailure(error) &&
            store.getState().refreshToken === currentRefreshToken
          ) {
            await clearInvalidSession();
          }
          throw error;
        }

        // The session changed while the refresh was in flight (logout or a new login): saving
        // this response would sign the runner back in, so it is discarded
        if (store.getState().refreshToken !== currentRefreshToken) {
          throw new ApiError({ status: 401, code: 'INVALID_TOKEN' });
        }

        await store.getState().setSession(refreshed);
        return refreshed.accessToken;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  }

  function isExpiredAccessToken(error: unknown): boolean {
    return error instanceof ApiError && error.status === 401 && error.code === 'INVALID_TOKEN';
  }

  /**
   * `POST /auth/logout` needs a valid access token, which lasts 15 minutes. When it has expired,
   * the session is rotated first and the new refresh token is the one revoked: the old one is
   * already replaced, so revoking it would leave the new one alive on the server.
   */
  async function revokeRefreshTokenOnServer(): Promise<void> {
    const send = (accessToken: string): Promise<void> => {
      const { refreshToken } = store.getState();
      if (!refreshToken) {
        return Promise.resolve();
      }
      const payload: LogoutRequest = { refreshToken };
      return sendRequest<void>(
        '/api/v1/auth/logout',
        {
          method: 'POST',
          body: payload,
          auth: false,
          headers: { Authorization: `Bearer ${accessToken}` },
        },
        true,
      );
    };

    const { accessToken } = store.getState();
    try {
      await send(accessToken ?? (await performRefresh()));
    } catch (error) {
      if (!isExpiredAccessToken(error)) {
        throw error;
      }
      await send(await performRefresh());
    }
  }

  async function sendRequest<TResponse>(
    path: string,
    options: ApiRequestOptions = {},
    isRetry: boolean = false,
    overrideAccessToken?: string,
  ): Promise<TResponse> {
    const method = options.method ?? 'GET';
    const requiresAuth = options.auth ?? true;
    const initialSession = store.getState();
    const tokenUsed = requiresAuth ? (overrideAccessToken ?? initialSession.accessToken) : null;
    const userIdAtStart = requiresAuth ? (initialSession.user?.id ?? null) : null;

    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
      ...options.headers,
    };

    if (tokenUsed) {
      headers.Authorization = `Bearer ${tokenUsed}`;
    }

    let serializedBody: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
      serializedBody = JSON.stringify(options.body);
    }

    const url = buildUrl(baseUrl, path, options.query);
    const response = await executeFetch(url, {
      method,
      headers,
      body: serializedBody,
      signal: options.signal,
    });

    if (response.ok) {
      if (response.status === 204) {
        return undefined as TResponse;
      }
      return (await parseJsonSafely(response)) as TResponse;
    }

    const problemPayload = await parseJsonSafely(response);
    const apiError = parseApiProblem(
      problemPayload,
      response.status,
      response.headers.get('retry-after'),
    );

    if (requiresAuth && !isRetry && apiError.status === 401 && apiError.code === 'INVALID_TOKEN') {
      const currentSession = store.getState();
      // Only retry when the session still belongs to the same signed-in user who started this
      // request: if another account signed in while it was in flight, reusing their token would
      // replay the previous user's request under the new account (D-86).
      if (
        !userIdAtStart ||
        currentSession.status !== 'authenticated' ||
        currentSession.user?.id !== userIdAtStart
      ) {
        throw apiError;
      }

      const latestToken = currentSession.accessToken;
      // If another request for the same user already rotated the token while this request was in
      // flight, reuse that fresh token directly.
      const freshAccessToken =
        latestToken && tokenUsed && latestToken !== tokenUsed
          ? latestToken
          : await performRefresh();

      const postRefreshSession = store.getState();
      if (
        postRefreshSession.status !== 'authenticated' ||
        postRefreshSession.user?.id !== userIdAtStart
      ) {
        throw apiError;
      }

      return sendRequest<TResponse>(path, options, true, freshAccessToken);
    }

    throw apiError;
  }

  return {
    baseUrl,

    request: <TResponse>(path: string, options?: ApiRequestOptions): Promise<TResponse> =>
      sendRequest<TResponse>(path, options),

    get: <TResponse>(
      path: string,
      options?: Omit<ApiRequestOptions, 'method' | 'body'>,
    ): Promise<TResponse> => sendRequest<TResponse>(path, { ...options, method: 'GET' }),

    post: <TResponse>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, 'method' | 'body'>,
    ): Promise<TResponse> => sendRequest<TResponse>(path, { ...options, method: 'POST', body }),

    put: <TResponse>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, 'method' | 'body'>,
    ): Promise<TResponse> => sendRequest<TResponse>(path, { ...options, method: 'PUT', body }),

    patch: <TResponse>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, 'method' | 'body'>,
    ): Promise<TResponse> => sendRequest<TResponse>(path, { ...options, method: 'PATCH', body }),

    delete: <TResponse = void>(
      path: string,
      options?: Omit<ApiRequestOptions, 'method' | 'body'>,
    ): Promise<TResponse> => sendRequest<TResponse>(path, { ...options, method: 'DELETE' }),

    /**
     * Revokes the current refresh token on the server when reachable and always clears local `SecureStore` state.
     */
    logout: async (): Promise<void> => {
      // A rotation in flight would otherwise save a new session after the local sign-out
      if (refreshInFlight) {
        await refreshInFlight.catch(() => undefined);
      }

      try {
        if (store.getState().refreshToken) {
          await revokeRefreshTokenOnServer();
        }
      } catch {
        // Local sign-out always succeeds even if the device is offline or the token already expired
      } finally {
        await clearInvalidSession('manual');
      }
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const apiClient = createApiClient({
  store: sessionStore,
  onSessionCleared: () => {
    queryClient.clear();
  },
});
