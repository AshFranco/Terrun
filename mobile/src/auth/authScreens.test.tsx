import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Linking, StyleSheet } from 'react-native';

import * as apiModule from '@/api';
import {
  ApiError,
  createAppQueryClient,
  legalDocumentsQueryKey,
  parseApiProblem,
  type LegalDocument,
} from '@/api';
import { es } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import ForgotPasswordScreen from '../../app/(auth)/forgot-password';
import LoginScreen from '../../app/(auth)/login';
import RegisterScreen from '../../app/(auth)/register';
import VerifyEmailScreen from '../../app/(auth)/verify-email';
import WelcomeScreen from '../../app/(auth)/welcome';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockSearchParams: { email?: string; reset?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
  }),
  useLocalSearchParams: () => mockSearchParams,
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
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

function makeSession(isEmailVerified: boolean): AuthResponse {
  return {
    accessToken: 'token-1',
    accessTokenExpiresAt: '2026-12-01T12:15:00Z',
    refreshToken: 'refresh-1',
    refreshTokenExpiresAt: '2026-12-31T12:00:00Z',
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: 'corredor@terrun.test',
      displayName: 'Corredor',
      handle: 'corredor',
      isEmailVerified,
      role: 'runner',
    },
  };
}

function renderWithQuery(ui: React.ReactElement, preloadLegal: boolean = true) {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  if (preloadLegal) {
    qc.setQueryData(legalDocumentsQueryKey, LEGAL_DOCS);
  }
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('CTZ-23 Auth screens (P-01 to P-04)', () => {
  beforeEach(async () => {
    mockReplace.mockClear();
    mockPush.mockClear();
    mockSearchParams = {};
    jest.restoreAllMocks();
    await sessionStore.getState().clearSession('none');
  });

  it('P-01 WelcomeScreen displays current legal document links and opens them', () => {
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithQuery(<WelcomeScreen />);

    fireEvent.press(screen.getByTestId('welcome-terms-link'));
    expect(openUrlSpy).toHaveBeenCalledWith(LEGAL_DOCS[0]!.url);

    fireEvent.press(screen.getByTestId('welcome-privacy-link'));
    expect(openUrlSpy).toHaveBeenCalledWith(LEGAL_DOCS[1]!.url);
  });

  it('P-01 WelcomeScreen gives up map height before pushing the legal links off the screen', () => {
    renderWithQuery(<WelcomeScreen />);

    const top = StyleSheet.flatten(screen.getByTestId('welcome-screen-top').props.style);
    expect(top.flexShrink).toBe(0);
    expect(top.flexGrow).toBeGreaterThan(1);
    expect(top.height).toBeUndefined();
    expect(top.minHeight).toBeLessThan(top.maxHeight / 2);
  });

  it('P-02 RegisterScreen requires both separate legal checkboxes and registers into P-04', async () => {
    const postSpy = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(makeSession(false));

    renderWithQuery(<RegisterScreen />);

    fireEvent.changeText(screen.getByTestId('register-email-input'), 'corredor@terrun.test');
    fireEvent.changeText(screen.getByTestId('register-password-input'), 'Corre-Piantini-2026!');
    fireEvent.press(screen.getByTestId('register-continue-button'));
    fireEvent.changeText(screen.getByTestId('register-display-name-input'), 'Rowlis Trinidad');
    fireEvent.changeText(screen.getByTestId('register-handle-input'), '@Rowlis.Run');

    // Check only terms first -> must block submission (Law 172-13 requires both checkboxes)
    fireEvent.press(screen.getByTestId('register-terms-checkbox'));
    fireEvent.press(screen.getByTestId('register-submit-button'));

    expect(screen.getByTestId('register-consents-error')).toBeTruthy();
    expect(postSpy).not.toHaveBeenCalled();

    // Now check privacy too and submit
    fireEvent.press(screen.getByTestId('register-privacy-checkbox'));
    fireEvent.press(screen.getByTestId('register-submit-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/verify-email');
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/auth/register',
      expect.objectContaining({
        displayName: 'Rowlis Trinidad',
        handle: 'rowlis.run',
        email: 'corredor@terrun.test',
        acceptedLegalDocumentIds: [LEGAL_DOCS[0]!.id, LEGAL_DOCS[1]!.id],
      }),
      { auth: false },
    );
    expect(sessionStore.getState().status).toBe('authenticated');
  });

  it('P-02 RegisterScreen maps 409 HANDLE_TAKEN to the handle field in Spanish', async () => {
    jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValue(new ApiError({ status: 409, code: 'HANDLE_TAKEN', traceId: 't-409' }));

    renderWithQuery(<RegisterScreen />);

    fireEvent.changeText(screen.getByTestId('register-email-input'), 'rowlis@terrun.test');
    fireEvent.changeText(screen.getByTestId('register-password-input'), 'Corre-Piantini-2026!');
    fireEvent.press(screen.getByTestId('register-continue-button'));
    fireEvent.changeText(screen.getByTestId('register-display-name-input'), 'Rowlis');
    fireEvent.changeText(screen.getByTestId('register-handle-input'), 'ashley');
    fireEvent.press(screen.getByTestId('register-terms-checkbox'));
    fireEvent.press(screen.getByTestId('register-privacy-checkbox'));
    fireEvent.press(screen.getByTestId('register-submit-button'));

    await waitFor(() => {
      expect(screen.getByText(es.errors.HANDLE_TAKEN)).toBeTruthy();
    });
  });

  it('P-02 RegisterScreen asks for the access data first and goes back without losing it', () => {
    renderWithQuery(<RegisterScreen />);

    fireEvent.press(screen.getByTestId('register-continue-button'));
    expect(screen.getByText(es.auth.validation.emailRequired)).toBeTruthy();
    expect(screen.queryByTestId('register-handle-input')).toBeNull();

    fireEvent.changeText(screen.getByTestId('register-email-input'), 'corredor@terrun.test');
    fireEvent.changeText(screen.getByTestId('register-password-input'), 'Corre-Piantini-2026!');
    fireEvent.press(screen.getByTestId('register-continue-button'));
    expect(screen.getByText('2 de 2')).toBeTruthy();

    fireEvent.press(screen.getByTestId('register-back-button'));
    expect(screen.getByText('1 de 2')).toBeTruthy();
    expect(screen.getByTestId('register-email-input').props.value).toBe('corredor@terrun.test');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('P-02 RegisterScreen returns to the step of the field that the server rejects', async () => {
    jest.spyOn(apiModule.apiClient, 'post').mockRejectedValue(
      parseApiProblem(
        {
          status: 400,
          code: 'VALIDATION_ERROR',
          traceId: 't-email',
          errors: { email: ['Invalid email.'] },
        },
        400,
      ),
    );
    renderWithQuery(<RegisterScreen />);

    fireEvent.changeText(screen.getByTestId('register-email-input'), 'corredor@terrun.test');
    fireEvent.changeText(screen.getByTestId('register-password-input'), 'Corre-Piantini-2026!');
    fireEvent.press(screen.getByTestId('register-continue-button'));
    fireEvent.changeText(screen.getByTestId('register-display-name-input'), 'Corredor');
    fireEvent.changeText(screen.getByTestId('register-handle-input'), 'corredor');
    fireEvent.press(screen.getByTestId('register-terms-checkbox'));
    fireEvent.press(screen.getByTestId('register-privacy-checkbox'));
    fireEvent.press(screen.getByTestId('register-submit-button'));

    expect(await screen.findByTestId('register-email-input')).toBeTruthy();
    expect(screen.getByText('1 de 2')).toBeTruthy();
  });

  it('P-03 LoginScreen shows Spanish alert on 401 INVALID_CREDENTIALS and routes verified users to map', async () => {
    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValueOnce(
        new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', traceId: 't-401' }),
      )
      .mockResolvedValueOnce(makeSession(true));

    renderWithQuery(<LoginScreen />);

    fireEvent.changeText(screen.getByTestId('login-email-input'), 'corredor@terrun.test');
    fireEvent.changeText(screen.getByTestId('login-password-input'), 'ClaveIncorrecta123!');
    fireEvent.press(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(screen.getByText(es.errors.INVALID_CREDENTIALS)).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('login-password-input'), 'Corre-Piantini-2026!');
    fireEvent.press(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(tabs)/map');
    });
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('P-04 VerifyEmailScreen confirms 6-digit code, starts 60s resend cooldown, and handles invalid code', async () => {
    jest.useFakeTimers();
    await sessionStore.getState().setSession(makeSession(false));

    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockResolvedValueOnce(undefined) // resend 202
      .mockRejectedValueOnce(
        new ApiError({ status: 400, code: 'VERIFICATION_CODE_INVALID', traceId: 't-code' }),
      )
      .mockResolvedValueOnce(undefined); // verify 204

    const view = renderWithQuery(<VerifyEmailScreen />);

    // Trigger resend -> 60s cooldown active
    fireEvent.press(screen.getByTestId('verify-email-resend-button'));
    await waitFor(() => {
      expect(screen.getByText('Reenviar código (60 s)')).toBeTruthy();
    });

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText('Reenviar código (59 s)')).toBeTruthy();

    // Non-numeric characters are stripped automatically
    fireEvent.changeText(screen.getByTestId('verify-email-code-input'), '12a34b5699');
    fireEvent.press(screen.getByTestId('verify-email-submit-button'));

    await waitFor(() => {
      expect(screen.getByText(es.errors.VERIFICATION_CODE_INVALID)).toBeTruthy();
    });

    // Retry valid code -> marks session verified and navigates to P-06 permissions onboarding
    fireEvent.changeText(screen.getByTestId('verify-email-code-input'), '654321');
    fireEvent.press(screen.getByTestId('verify-email-submit-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/onboarding/profile');
    });
    expect(sessionStore.getState().user?.isEmailVerified).toBe(true);
    expect(postSpy).toHaveBeenCalledTimes(3);

    view.unmount();
    jest.useRealTimers();
  });

  it('P-05 ForgotPasswordScreen sends code, enforces cooldown, hides raw server detail, and resets password', async () => {
    jest.useFakeTimers();
    mockSearchParams = { email: '  corredor@terrun.test  ' };

    const postSpy = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockResolvedValueOnce(undefined) // forgot-password 202
      .mockRejectedValueOnce(
        parseApiProblem(
          {
            status: 400,
            code: 'VALIDATION_ERROR',
            traceId: 't-common-pw',
            detail: 'Internal English detail must never render',
            errors: { newPassword: ['The password is too common.'] },
          },
          400,
        ),
      )
      .mockRejectedValueOnce(
        parseApiProblem(
          {
            status: 400,
            code: 'VERIFICATION_CODE_INVALID',
            traceId: 't-bad-code',
            detail: 'The password reset code is wrong, expired or used up.',
          },
          400,
        ),
      )
      .mockResolvedValueOnce(undefined); // reset-password 204

    const view = renderWithQuery(<ForgotPasswordScreen />, false);

    expect(screen.getByTestId('forgot-password-email-input').props.value).toBe(
      'corredor@terrun.test',
    );

    fireEvent.press(screen.getByTestId('forgot-password-send-button'));
    await waitFor(() => {
      expect(screen.getByText('Reenviar código (60 s)')).toBeTruthy();
    });

    // The email is only in the first step, and the confirmation is the eye button
    expect(screen.queryByTestId('forgot-password-email-input')).toBeNull();
    fireEvent.changeText(screen.getByTestId('forgot-password-code-input'), '12x34y569');
    fireEvent.press(screen.getByTestId('forgot-password-reset-button'));
    expect(screen.getByText(es.auth.validation.passwordRequired)).toBeTruthy();
    expect(postSpy).toHaveBeenCalledTimes(1);

    fireEvent.changeText(screen.getByTestId('forgot-password-new-password-input'), '1234567890');

    // A common password maps server `newPassword` error in Spanish without leaking raw detail
    fireEvent.press(screen.getByTestId('forgot-password-reset-button'));

    await waitFor(() => {
      expect(screen.getByText(es.auth.validation.passwordRejected)).toBeTruthy();
    });
    expect(screen.queryByText(/Internal English detail/)).toBeNull();

    // Strong password with wrong code maps VERIFICATION_CODE_INVALID to code field
    fireEvent.changeText(
      screen.getByTestId('forgot-password-new-password-input'),
      'Nueva-Clave-Mirador-2026!',
    );
    fireEvent.press(screen.getByTestId('forgot-password-reset-button'));

    await waitFor(() => {
      expect(screen.getByText(es.errors.VERIFICATION_CODE_INVALID)).toBeTruthy();
    });
    expect(screen.queryByText(/expired or used up/)).toBeNull();

    // Valid code completes reset and redirects to P-03 with reset notice
    fireEvent.changeText(screen.getByTestId('forgot-password-code-input'), '908172');
    fireEvent.press(screen.getByTestId('forgot-password-reset-button'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/(auth)/login',
        params: { email: 'corredor@terrun.test', reset: '1' },
      });
    });

    view.unmount();
    jest.useRealTimers();
  });

  it('P-05 ForgotPasswordScreen lets runner enter an existing code directly and clamps oversized deep-link email params', async () => {
    mockSearchParams = { email: `${'a'.repeat(300)}@terrun.test` };
    const postSpy = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(undefined);

    renderWithQuery(<ForgotPasswordScreen />, false);

    // Deep-link email param is clamped to EMAIL_MAX_LENGTH (254)
    expect(screen.getByTestId('forgot-password-email-input').props.value).toHaveLength(254);

    fireEvent.changeText(screen.getByTestId('forgot-password-email-input'), 'corredor@terrun.test');
    fireEvent.press(screen.getByTestId('forgot-password-have-code-button'));

    fireEvent.changeText(screen.getByTestId('forgot-password-code-input'), '314159');
    fireEvent.changeText(
      screen.getByTestId('forgot-password-new-password-input'),
      'Clave-Fuerte-Directa-2026!',
    );
    fireEvent.press(screen.getByTestId('forgot-password-reset-button'));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/api/v1/auth/reset-password',
        {
          email: 'corredor@terrun.test',
          code: '314159',
          newPassword: 'Clave-Fuerte-Directa-2026!',
        },
        { auth: false },
      );
    });
  });
});
