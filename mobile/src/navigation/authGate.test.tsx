import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { createAppQueryClient } from '@/api';
import { sessionStore } from '@/state';

import WelcomeScreen from '../../app/(auth)/welcome';
import { AuthNavigationGate } from './AuthNavigationGate';
import { resolveAuthRedirect } from './authGate';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockSegments: string[] = ['(tabs)', 'map'];

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
  }),
  useSegments: () => mockSegments,
  useNavigationContainerRef: () => ({
    isReady: () => true,
    addListener: () => () => undefined,
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

describe('resolveAuthRedirect', () => {
  it('never redirects while session state is hydrating', () => {
    expect(resolveAuthRedirect('hydrating', ['(tabs)', 'map'], 'none')).toBeNull();
  });

  it('sends first-time or manually signed-out users to /(auth)/welcome', () => {
    expect(resolveAuthRedirect('unauthenticated', ['(tabs)', 'map'], 'none')).toBe(
      '/(auth)/welcome',
    );
    expect(resolveAuthRedirect('unauthenticated', ['(tabs)', 'profile'], 'manual')).toBe(
      '/(auth)/welcome',
    );
    expect(resolveAuthRedirect('unauthenticated', ['(auth)', 'login'], 'none')).toBeNull();
  });

  it('sends runners whose refresh token expired directly to /(auth)/login', () => {
    expect(resolveAuthRedirect('unauthenticated', ['(tabs)', 'map'], 'expired')).toBe(
      '/(auth)/login',
    );
  });

  it('redirects authenticated runners out of (auth) except /(auth)/verify-email (P-04)', () => {
    expect(resolveAuthRedirect('authenticated', ['(auth)', 'login'], 'none')).toBe('/(tabs)/map');
    expect(resolveAuthRedirect('authenticated', ['(auth)', 'welcome'], 'none')).toBe('/(tabs)/map');
    expect(resolveAuthRedirect('authenticated', ['(auth)', 'verify-email'], 'none')).toBeNull();
    expect(resolveAuthRedirect('authenticated', ['(tabs)', 'map'], 'none')).toBeNull();
  });

  it('sends authenticated runners with an unverified email from (auth) to /(auth)/verify-email (D-26)', () => {
    expect(resolveAuthRedirect('authenticated', ['(auth)', 'register'], 'none', false)).toBe(
      '/(auth)/verify-email',
    );
    expect(resolveAuthRedirect('authenticated', ['(auth)', 'login'], 'none', false)).toBe(
      '/(auth)/verify-email',
    );
    expect(
      resolveAuthRedirect('authenticated', ['(auth)', 'verify-email'], 'none', false),
    ).toBeNull();
    // "Continue to the app for now" in P-04 leads to the tabs, and the gate lets the runner stay
    expect(resolveAuthRedirect('authenticated', ['(tabs)', 'map'], 'none', false)).toBeNull();
  });
});

describe('AuthNavigationGate and WelcomeScreen', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockPush.mockClear();
    mockSegments = ['(tabs)', 'map'];
  });

  it('redirects protected routes to /(auth)/login when session expires', async () => {
    await sessionStore.getState().clearSession('expired');

    render(
      <AuthNavigationGate>
        <Text>Protected content</Text>
      </AuthNavigationGate>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });
  });

  it('renders localized WelcomeScreen actions and navigates to register and login', () => {
    const qc = createAppQueryClient();
    qc.setDefaultOptions({ queries: { retry: false, gcTime: 0 } });
    qc.setQueryData(['legal', 'current'], []);

    const view = render(
      <QueryClientProvider client={qc}>
        <WelcomeScreen />
      </QueryClientProvider>,
    );

    fireEvent.press(screen.getByTestId('welcome-register-button'));
    expect(mockPush).toHaveBeenCalledWith('/(auth)/register');

    fireEvent.press(screen.getByTestId('welcome-login-button'));
    expect(mockPush).toHaveBeenCalledWith('/(auth)/login');
    view.unmount();
    qc.clear();
  });
});
