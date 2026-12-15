import { act, fireEvent } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { queryClient, type LegalDocument } from '@/api';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import ForgotPasswordScreen from '../../app/(auth)/forgot-password';
import LoginScreen from '../../app/(auth)/login';
import RegisterScreen from '../../app/(auth)/register';
import VerifyEmailScreen from '../../app/(auth)/verify-email';
import WelcomeScreen from '../../app/(auth)/welcome';
import RootLayout from '../../app/_layout';

// Real router and real gate: the screens and AuthNavigationGate both react to the new session,
// and only an end-to-end render shows which navigation wins (review of #168).
const mockSecureStoreMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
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
    accessToken: 'access-flow',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'refresh-flow',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: '01937c6a-5555-7000-8000-000000000005',
      email: 'corredor@terrun.test',
      displayName: 'Corredor',
      handle: 'corredor',
      isEmailVerified,
      role: 'runner',
    },
  };
}

function mockApi(isEmailVerified: boolean): void {
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/auth/forgot-password')) {
      return new Response(null, { status: 202 });
    }
    if (url.endsWith('/auth/reset-password')) {
      return new Response(null, { status: 204 });
    }
    const body = url.endsWith('/api/v1/legal/current') ? LEGAL_DOCS : makeSession(isEmailVerified);
    return new Response(JSON.stringify(body), {
      status: url.endsWith('/auth/register') ? 201 : 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
}

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': WelcomeScreen,
  '(auth)/login': LoginScreen,
  '(auth)/register': RegisterScreen,
  '(auth)/verify-email': VerifyEmailScreen,
  '(auth)/forgot-password': ForgotPasswordScreen,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text>Mapa</Text>,
};

type RouterView = ReturnType<typeof renderRouter>;

async function logIn(): Promise<RouterView> {
  const view = renderRouter(routes, { initialUrl: '/login' });
  fireEvent.changeText(await screen.findByTestId('login-email-input'), 'corredor@terrun.test');
  fireEvent.changeText(screen.getByTestId('login-password-input'), 'una-clave-larga-1');
  await act(async () => {
    fireEvent.press(screen.getByTestId('login-submit-button'));
  });
  return view;
}

describe('auth flow with the real router and AuthNavigationGate', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    queryClient.clear();
    mockSecureStoreMemory.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('P-02 sends a new runner to P-04 after registering (D-26)', async () => {
    mockApi(false);
    const view = renderRouter(routes, { initialUrl: '/register' });

    fireEvent.changeText(await screen.findByTestId('register-display-name-input'), 'Corredor');
    fireEvent.changeText(screen.getByTestId('register-handle-input'), '@Corredor');
    fireEvent.changeText(screen.getByTestId('register-email-input'), 'corredor@terrun.test');
    fireEvent.changeText(screen.getByTestId('register-password-input'), 'una-clave-larga-1');
    fireEvent.press(await screen.findByTestId('register-terms-checkbox'));
    fireEvent.press(screen.getByTestId('register-privacy-checkbox'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('register-submit-button'));
    });

    expect(view.getPathname()).toBe('/verify-email');
  });

  it('P-03 sends a runner whose email is not verified to P-04 after logging in', async () => {
    mockApi(false);
    const view = await logIn();

    expect(view.getPathname()).toBe('/verify-email');
  });

  it('P-03 sends a verified runner to the map after logging in', async () => {
    mockApi(true);
    const view = await logIn();

    expect(view.getPathname()).toBe('/map');
  });

  it('P-04 lets an unverified runner continue to the app for now', async () => {
    mockApi(false);
    const view = await logIn();
    await act(async () => {
      fireEvent.press(await screen.findByTestId('verify-email-continue-button'));
    });

    expect(view.getPathname()).toBe('/map');
  });

  it('P-03 -> P-05 -> P-03 completes password recovery with real router and logs in with new password', async () => {
    mockApi(true);
    const view = renderRouter(routes, { initialUrl: '/login' });

    fireEvent.changeText(await screen.findByTestId('login-email-input'), 'corredor@terrun.test');
    await act(async () => {
      fireEvent.press(screen.getByTestId('login-forgot-password-button'));
    });

    expect(view.getPathname()).toBe('/forgot-password');
    expect((await screen.findByTestId('forgot-password-email-input')).props.value).toBe(
      'corredor@terrun.test',
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('forgot-password-send-button'));
    });

    fireEvent.changeText(await screen.findByTestId('forgot-password-code-input'), '847261');
    fireEvent.changeText(
      screen.getByTestId('forgot-password-new-password-input'),
      'Nueva-Clave-Segura-2026!',
    );
    fireEvent.changeText(
      screen.getByTestId('forgot-password-confirm-password-input'),
      'Nueva-Clave-Segura-2026!',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('forgot-password-reset-button'));
    });

    expect(view.getPathname()).toBe('/login');
    expect(await screen.findByTestId('login-banner-info')).toBeTruthy();
    expect(screen.getByTestId('login-email-input').props.value).toBe('corredor@terrun.test');

    fireEvent.changeText(screen.getByTestId('login-password-input'), 'Nueva-Clave-Segura-2026!');
    await act(async () => {
      fireEvent.press(screen.getByTestId('login-submit-button'));
    });

    expect(view.getPathname()).toBe('/map');
  });

  it('AuthNavigationGate redirects an authenticated runner away from /forgot-password', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(true));
    });

    const view = renderRouter(routes, { initialUrl: '/forgot-password' });
    await screen.findByText('Mapa');

    expect(view.getPathname()).toBe('/map');
  });
});
