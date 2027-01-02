import type { SignInResponse, User } from '@react-native-google-signin/google-signin';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import React from 'react';
import { TurboModuleRegistry } from 'react-native';

import {
  ApiError,
  createAppQueryClient,
  legalDocumentsQueryKey,
  loginWithGoogle,
  type LegalDocument,
} from '@/api';
import * as apiModule from '@/api/client';
import {
  extractGoogleIdToken,
  isNativeGoogleSignInAvailable,
  mapNativeGoogleSignInError,
  readGoogleClientConfig,
  resetGoogleSignInConfigCacheForTests,
} from '@/auth';
import { es } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import LoginScreen from '../../app/(auth)/login';
import RegisterScreen from '../../app/(auth)/register';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockSecureStoreMemory = new Map<string, string>();

const mockConfigure = jest.fn();
const mockHasPlayServices = jest.fn();
const mockSignIn = jest.fn();
const mockSignOut = jest.fn();

const MOCK_STATUS_CODES = {
  SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
  IN_PROGRESS: 'IN_PROGRESS',
  PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
  NULL_PRESENTER: 'NULL_PRESENTER',
} as const;

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
}));

jest.mock('expo-location', () => ({
  PermissionStatus: {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  },
  getForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: (...args: unknown[]) => mockConfigure(...args),
    hasPlayServices: (...args: unknown[]) => mockHasPlayServices(...args),
    signIn: (...args: unknown[]) => mockSignIn(...args),
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
  statusCodes: MOCK_STATUS_CODES,
}));

const LEGAL_DOCS: LegalDocument[] = [
  {
    id: '01937c6a-aaaa-7000-8000-000000000001',
    type: 'terms',
    version: '1.0',
    url: 'https://terrun.example/terms',
    effectiveFrom: '2026-11-17T00:00:00Z',
  },
  {
    id: '01937c6a-bbbb-7000-8000-000000000002',
    type: 'privacy',
    version: '1.0',
    url: 'https://terrun.example/privacy',
    effectiveFrom: '2026-11-17T00:00:00Z',
  },
];

const GOOGLE_SESSION: AuthResponse = {
  accessToken: 'google-access-token',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'google-refresh-token',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: '01937c6a-9999-7000-8000-000000000056',
    email: 'corredor.google@terrun.test',
    displayName: 'Corredor Google',
    handle: 'corredor.google',
    isEmailVerified: true,
    role: 'runner',
  },
};

function makeSuccessResponse(idToken: string | null): SignInResponse {
  const user: User = {
    user: {
      id: 'google-sub-1',
      name: 'Corredor Google',
      email: 'corredor.google@terrun.test',
      photo: null,
      familyName: 'Google',
      givenName: 'Corredor',
    },
    scopes: ['email', 'profile'],
    idToken,
    serverAuthCode: null,
  };
  return { type: 'success', data: user };
}

function renderScreen(element: React.ReactElement) {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  qc.setQueryData(legalDocumentsQueryKey, LEGAL_DOCS);
  return render(<QueryClientProvider client={qc}>{element}</QueryClientProvider>);
}

function renderLoginScreen() {
  return renderScreen(<LoginScreen />);
}

function renderRegisterScreen() {
  return renderScreen(<RegisterScreen />);
}

describe('CTZ-56 native Google Sign-In on P-03 (RF-04, D-85)', () => {
  const originalWebId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const originalTurboGet = TurboModuleRegistry.get.bind(TurboModuleRegistry);
  let turboGetSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.restoreAllMocks();
    resetGoogleSignInConfigCacheForTests();
    mockReplace.mockClear();
    mockPush.mockClear();
    mockConfigure.mockReset();
    mockHasPlayServices.mockReset().mockResolvedValue(true);
    mockSignIn.mockReset();
    mockSignOut.mockReset().mockResolvedValue(null);
    mockSecureStoreMemory.clear();
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

    turboGetSpy = jest
      .spyOn(TurboModuleRegistry, 'get')
      .mockImplementation((name: string) =>
        name === 'RNGoogleSignin' ? {} : originalTurboGet(name),
      );
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
      expires: 'never',
    });
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);

    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterAll(() => {
    if (originalWebId !== undefined) {
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = originalWebId;
    } else {
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    }
  });

  it('reads only EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and normalizes native responses and errors', () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'android-only-not-used-in-code';
    expect(readGoogleClientConfig().isConfigured).toBe(false);
    delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;

    expect(readGoogleClientConfig('   ').isConfigured).toBe(false);

    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';
    expect(readGoogleClientConfig()).toEqual({
      webClientId: 'web-id.apps.googleusercontent.com',
      isConfigured: true,
    });

    expect(extractGoogleIdToken({ type: 'cancelled', data: null })).toEqual({
      status: 'cancelled',
    });
    expect(extractGoogleIdToken(makeSuccessResponse(null))).toEqual({
      status: 'error',
      message: es.auth.login.googleMissingToken,
    });
    expect(extractGoogleIdToken(makeSuccessResponse('native-id-token'))).toEqual({
      status: 'success',
      idToken: 'native-id-token',
    });

    expect(
      mapNativeGoogleSignInError({ code: MOCK_STATUS_CODES.SIGN_IN_CANCELLED }, MOCK_STATUS_CODES),
    ).toEqual({ status: 'cancelled' });
    expect(
      mapNativeGoogleSignInError({ code: MOCK_STATUS_CODES.IN_PROGRESS }, MOCK_STATUS_CODES),
    ).toEqual({ status: 'cancelled' });
    expect(
      mapNativeGoogleSignInError(
        { code: MOCK_STATUS_CODES.PLAY_SERVICES_NOT_AVAILABLE },
        MOCK_STATUS_CODES,
      ),
    ).toEqual({ status: 'error', message: es.auth.login.googleFailed });
  });

  it('rejects empty Google ID token before calling POST /api/v1/auth/google', async () => {
    const postSpy = jest.spyOn(apiModule.apiClient, 'post');
    await expect(loginWithGoogle({ idToken: '   ' })).rejects.toThrow();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('hides the Google button when webClientId is unset or when running in Expo Go without RNGoogleSignin', () => {
    renderLoginScreen();
    expect(screen.queryByTestId('login-google-button')).toBeNull();

    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';
    turboGetSpy.mockImplementation((name: string) =>
      name === 'RNGoogleSignin' ? null : originalTurboGet(name),
    );
    expect(isNativeGoogleSignInAvailable('android')).toBe(false);

    renderLoginScreen();
    expect(screen.queryByTestId('login-google-button')).toBeNull();
  });

  it('signs in a returning Google user directly to the map when P-06 was completed or OS location is already granted', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';
    mockSecureStoreMemory.set('terrun.permissions_onboarding_v1', '1');

    mockSignIn.mockResolvedValue(makeSuccessResponse('google-native-jwt-1'));
    const postSpy = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(GOOGLE_SESSION);

    const firstView = renderLoginScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/map');
    });
    expect(mockConfigure).toHaveBeenCalledWith({
      webClientId: 'web-id.apps.googleusercontent.com',
    });
    // Clears cached native Google account before signIn so Android always shows the account picker
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut.mock.invocationCallOrder[0]!).toBeLessThan(
      mockSignIn.mock.invocationCallOrder[0]!,
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/auth/google',
      expect.objectContaining({ idToken: 'google-native-jwt-1' }),
      { auth: false },
    );
    expect(sessionStore.getState().status).toBe('authenticated');
    firstView.unmount();

    // Even if SecureStore flag is missing, an already-granted OS location permission skips P-06
    mockSecureStoreMemory.clear();
    mockReplace.mockClear();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
      status: Location.PermissionStatus.GRANTED,
      canAskAgain: true,
      granted: true,
      expires: 'never',
    });
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);

    renderLoginScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/map');
    });
    expect(mockSecureStoreMemory.get('terrun.permissions_onboarding_v1')).toBe('1');
  });

  it('offers Google Sign-In on P-02 register screen and completes first-time consent flow', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';

    mockSignIn.mockResolvedValue(makeSuccessResponse('google-register-jwt'));
    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValueOnce(new ApiError({ status: 400, code: 'CONSENT_REQUIRED' }))
      .mockResolvedValueOnce(GOOGLE_SESSION);

    renderRegisterScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    expect(await screen.findByTestId('google-consent-card')).toBeTruthy();
    fireEvent.press(screen.getByTestId('google-consent-terms-checkbox'));
    fireEvent.press(screen.getByTestId('google-consent-privacy-checkbox'));
    fireEvent.press(screen.getByTestId('google-consent-submit-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/onboarding/profile');
    });
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('shows Law 172-13 unchecked consents on 400 CONSENT_REQUIRED and routes first-time Google users to the profile step', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';

    mockSignIn.mockResolvedValue(makeSuccessResponse('google-first-signup-jwt'));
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
      expect(mockReplace).toHaveBeenCalledWith('/onboarding/profile');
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

  it('cancels silently, signs out native session when consent is cancelled, and shows sanitized errors for 403 and 503', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';

    mockSignIn.mockResolvedValueOnce({ type: 'cancelled', data: null });
    renderLoginScreen();
    fireEvent.press(screen.getByTestId('login-google-button'));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('login-google-button').props.accessibilityState.disabled).toBe(
        false,
      );
    });
    expect(screen.queryByTestId('login-banner-error')).toBeNull();

    // Consent cancellation clears native Google session
    mockSignIn.mockResolvedValueOnce(makeSuccessResponse('google-cancel-consent-jwt'));
    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValueOnce(new ApiError({ status: 400, code: 'CONSENT_REQUIRED' }))
      .mockRejectedValueOnce(new ApiError({ status: 403, code: 'EMAIL_NOT_VERIFIED' }))
      .mockRejectedValueOnce(new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE' }));

    fireEvent.press(screen.getByTestId('login-google-button'));
    expect(await screen.findByTestId('google-consent-card')).toBeTruthy();
    const signOutsBeforeCancel = mockSignOut.mock.calls.length;
    fireEvent.press(screen.getByTestId('google-consent-cancel-button'));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(signOutsBeforeCancel + 1);
    });

    // Unverified existing account (403 EMAIL_NOT_VERIFIED)
    mockSignIn.mockResolvedValueOnce(makeSuccessResponse('google-jwt-unverified'));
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
    mockSignIn.mockResolvedValueOnce(makeSuccessResponse('google-jwt-503'));
    fireEvent.press(screen.getByTestId('login-google-button'));
    expect(await screen.findByTestId('login-banner-error')).toHaveTextContent(
      es.errors.SERVICE_UNAVAILABLE,
    );
    expect(postSpy).toHaveBeenCalledTimes(3);
  });
});
