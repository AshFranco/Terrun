import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { AuthSessionResult } from 'expo-auth-session';
import React from 'react';

import * as apiModule from '@/api';
import {
  ApiError,
  createAppQueryClient,
  legalDocumentsQueryKey,
  loginWithGoogle,
  type LegalDocument,
} from '@/api';
import { extractGoogleIdToken, readGoogleClientConfig } from '@/auth';
import { es } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import LoginScreen from '../../app/(auth)/login';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockPromptAsync = jest.fn<Promise<AuthSessionResult>, []>();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

jest.mock('expo-auth-session/providers/google', () => ({
  useAuthRequest: jest.fn(() => [{ url: 'https://accounts.google.com' }, null, mockPromptAsync]),
}));

const LEGAL_DOCS: LegalDocument[] = [
  {
    id: '6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01',
    type: 'terms',
    version: '1.0',
    url: 'https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/terminos-v1.0.md',
    effectiveFrom: '2026-11-17T00:00:00Z',
  },
  {
    id: '6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e02',
    type: 'privacy',
    version: '1.0',
    url: 'https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/privacidad-v1.0.md',
    effectiveFrom: '2026-11-17T00:00:00Z',
  },
];

const GOOGLE_SESSION: AuthResponse = {
  accessToken: 'jwt-google-access',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'jwt-google-refresh',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: '01937c6a-5555-7000-8000-000000000056',
    email: 'corredor.google@terrun.test',
    displayName: 'Corredor Google',
    handle: 'corredor.google',
    isEmailVerified: true,
    role: 'runner',
  },
};

function renderLoginScreen() {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  qc.setQueryData(legalDocumentsQueryKey, LEGAL_DOCS);
  return render(
    <QueryClientProvider client={qc}>
      <LoginScreen />
    </QueryClientProvider>,
  );
}

describe('CTZ-56 Google Sign-In on P-03 (RF-04)', () => {
  const originalAndroidId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
  const originalIosId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const originalWebId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockReplace.mockClear();
    mockPush.mockClear();
    mockPromptAsync.mockReset();
    delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterAll(() => {
    if (originalAndroidId !== undefined) {
      process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = originalAndroidId;
    } else {
      delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
    }
    if (originalIosId !== undefined) {
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = originalIosId;
    } else {
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    }
    if (originalWebId !== undefined) {
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = originalWebId;
    } else {
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    }
  });

  it('reads platform-specific public client IDs and normalizes auth session results', () => {
    expect(readGoogleClientConfig({}, 'android').isConfigured).toBe(false);
    expect(
      readGoogleClientConfig({ EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID: '  ' }, 'android')
        .isConfigured,
    ).toBe(false);
    expect(
      readGoogleClientConfig(
        { EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID: 'android-id.apps.googleusercontent.com' },
        'android',
      ).isConfigured,
    ).toBe(true);
    expect(
      readGoogleClientConfig(
        { EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID: 'android-id.apps.googleusercontent.com' },
        'web',
      ).isConfigured,
    ).toBe(false);

    expect(extractGoogleIdToken({ type: 'cancel' })).toEqual({ status: 'cancelled' });
    expect(extractGoogleIdToken({ type: 'dismiss' })).toEqual({ status: 'cancelled' });
    expect(
      extractGoogleIdToken({
        type: 'success',
        url: 'terrun://',
        params: {},
        authentication: {
          accessToken: 'at',
          idToken: 'pkce-id-token',
          tokenType: 'bearer',
          issuedAt: 1,
          refreshToken: undefined,
          scope: undefined,
          state: undefined,
          expiresIn: 3600,
        } as unknown as NonNullable<
          Extract<AuthSessionResult, { type: 'success' }>['authentication']
        >,
        errorCode: null,
      }),
    ).toEqual({ status: 'success', idToken: 'pkce-id-token' });
    expect(
      extractGoogleIdToken({
        type: 'success',
        url: 'terrun://',
        params: { id_token: 'param-id-token' },
        authentication: null,
        errorCode: null,
      }),
    ).toEqual({ status: 'success', idToken: 'param-id-token' });
  });

  it('rejects empty Google ID token before calling POST /api/v1/auth/google', async () => {
    const postSpy = jest.spyOn(apiModule.apiClient, 'post');
    await expect(loginWithGoogle({ idToken: '   ' })).rejects.toThrow();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('hides the Google button in P-03 when no client ID is configured', () => {
    renderLoginScreen();
    expect(screen.queryByTestId('login-google-button')).toBeNull();
  });

  it('signs in a returning Google user and navigates to the map', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'android-client-id';
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-client-id';
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client-id';

    mockPromptAsync.mockResolvedValue({
      type: 'success',
      url: 'terrun://',
      params: { id_token: 'google-oidc-jwt-1' },
      authentication: null,
      errorCode: null,
    });
    const postSpy = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(GOOGLE_SESSION);

    renderLoginScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/map');
    });
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/auth/google',
      expect.objectContaining({ idToken: 'google-oidc-jwt-1' }),
      { auth: false },
    );
    expect(sessionStore.getState().status).toBe('authenticated');
  });

  it('shows Law 172-13 unchecked consents on 400 CONSENT_REQUIRED and completes first-time Google signup', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'android-client-id';
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-client-id';
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client-id';

    mockPromptAsync.mockResolvedValue({
      type: 'success',
      url: 'terrun://',
      params: { id_token: 'google-first-signup-jwt' },
      authentication: null,
      errorCode: null,
    });

    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValueOnce(new ApiError({ status: 400, code: 'CONSENT_REQUIRED' }))
      .mockResolvedValueOnce(GOOGLE_SESSION);

    renderLoginScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    expect(await screen.findByTestId('google-consent-card')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    // Submitting without checking both boxes shows validation error and does NOT call backend
    fireEvent.press(screen.getByTestId('google-consent-submit-button'));
    expect(await screen.findByTestId('google-consent-error')).toBeTruthy();
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Check both Law 172-13 checkboxes separately and confirm
    fireEvent.press(screen.getByTestId('google-consent-terms-checkbox'));
    fireEvent.press(screen.getByTestId('google-consent-privacy-checkbox'));
    fireEvent.press(screen.getByTestId('google-consent-submit-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/map');
    });
    expect(postSpy).toHaveBeenLastCalledWith(
      '/api/v1/auth/google',
      expect.objectContaining({
        idToken: 'google-first-signup-jwt',
        acceptedLegalDocumentIds: [LEGAL_DOCS[0]!.id, LEGAL_DOCS[1]!.id],
      }),
      { auth: false },
    );
  });

  it('handles prompt cancellation silently and shows sanitized errors for 403 and 503', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'android-client-id';
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-client-id';
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client-id';

    mockPromptAsync.mockResolvedValueOnce({ type: 'cancel' });
    renderLoginScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    await waitFor(() => {
      expect(mockPromptAsync).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('login-google-button').props.accessibilityState.disabled).toBe(
        false,
      );
    });
    expect(screen.queryByTestId('login-banner-error')).toBeNull();

    // Unverified existing account (403 EMAIL_NOT_VERIFIED)
    mockPromptAsync.mockResolvedValueOnce({
      type: 'success',
      url: 'terrun://',
      params: { id_token: 'google-jwt-unverified' },
      authentication: null,
      errorCode: null,
    });
    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValueOnce(new ApiError({ status: 403, code: 'EMAIL_NOT_VERIFIED' }))
      .mockRejectedValueOnce(new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE' }));

    fireEvent.press(screen.getByTestId('login-google-button'));
    expect(await screen.findByTestId('login-banner-error')).toHaveTextContent(
      es.errors.EMAIL_NOT_VERIFIED,
    );
    expect(mockReplace).not.toHaveBeenCalled();

    // Service unavailable (503 SERVICE_UNAVAILABLE)
    await waitFor(() => {
      expect(screen.getByTestId('login-google-button').props.accessibilityState.disabled).toBe(
        false,
      );
    });
    mockPromptAsync.mockResolvedValueOnce({
      type: 'success',
      url: 'terrun://',
      params: { id_token: 'google-jwt-503' },
      authentication: null,
      errorCode: null,
    });
    fireEvent.press(screen.getByTestId('login-google-button'));
    expect(await screen.findByTestId('login-banner-error')).toHaveTextContent(
      es.errors.SERVICE_UNAVAILABLE,
    );
    expect(postSpy).toHaveBeenCalledTimes(2);
  });
});
