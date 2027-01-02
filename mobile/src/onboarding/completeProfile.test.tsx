import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { apiClient, createAppQueryClient, type MeResponse } from '@/api';
import { es } from '@/i18n';
import { sessionStore } from '@/state';

import CompleteProfileScreen from '../../app/onboarding/profile';

const mockReplace = jest.fn();
const mockSecureStore = new Map<string, string>();

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: {}, ImageManipulator: {} }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));

const ME = {
  profile: {
    displayName: 'Ana',
    handle: 'ana.corre',
    photoUrl: null,
    bio: null,
    city: null,
    country: null,
    birthDate: null,
    sex: 'undisclosed',
    weightKg: null,
    heightCm: null,
    isPrivate: false,
  },
} as MeResponse;

function renderScreen() {
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false }, mutations: { retry: false } });
  return render(
    <QueryClientProvider client={queryClient}>
      <CompleteProfileScreen />
    </QueryClientProvider>,
  );
}

describe('Complete your profile, after the first verification', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    mockReplace.mockClear();
    mockSecureStore.clear();
    jest.spyOn(apiClient, 'get').mockResolvedValue(ME);
    await sessionStore.getState().setSession({
      accessToken: 'access',
      accessTokenExpiresAt: '2030-01-01T00:15:00Z',
      refreshToken: 'refresh',
      refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
      user: {
        id: '01937c6a-4444-7000-8000-000000000001',
        email: 'ana@terrun.test',
        displayName: 'Ana',
        handle: 'ana.corre',
        isEmailVerified: true,
        role: 'runner',
      },
    });
  });

  it('goes on to the location permission without saving anything', async () => {
    const patchSpy = jest.spyOn(apiClient, 'patch');
    renderScreen();

    fireEvent.press(screen.getByTestId('complete-profile-skip-button'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/onboarding/permissions'));
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it('goes to the map when the location step was already done', async () => {
    mockSecureStore.set('terrun.permissions_onboarding_v1', '1');
    renderScreen();

    fireEvent.press(screen.getByTestId('complete-profile-skip-button'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/map'));
  });

  it('saves only what the runner filled in', async () => {
    const patchSpy = jest.spyOn(apiClient, 'patch').mockResolvedValue(ME);
    renderScreen();
    await screen.findByText('A');

    fireEvent.changeText(screen.getByTestId('complete-profile-city-input'), 'Santo Domingo');
    fireEvent.press(screen.getByTestId('complete-profile-country-field'));
    fireEvent.changeText(screen.getByTestId('profile-country-search'), 'dominicana');
    fireEvent.press(screen.getByTestId('profile-country-DO'));
    expect(screen.getByText('República Dominicana')).toBeTruthy();

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());
    fireEvent.press(screen.getByTestId('complete-profile-save-button'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/onboarding/permissions'));
    expect(patchSpy).toHaveBeenCalledWith('/api/v1/me/profile', {
      city: 'Santo Domingo',
      country: 'DO',
    });
  });

  it('keeps what was typed when saving fails, and still lets the runner skip it', async () => {
    jest.spyOn(apiClient, 'patch').mockRejectedValue(new Error('SECRET_SERVER_DETAIL'));
    renderScreen();
    await screen.findByText('A');

    fireEvent.changeText(screen.getByTestId('complete-profile-bio-input'), 'Por el Mirador');
    fireEvent.press(screen.getByTestId('complete-profile-save-button'));
    expect(await screen.findByTestId('complete-profile-banner')).toBeTruthy();
    expect(screen.queryByText(/SECRET/)).toBeNull();
    expect(screen.getByTestId('complete-profile-bio-input').props.value).toBe('Por el Mirador');

    fireEvent.press(screen.getByText(es.onboarding.profile.skip));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/onboarding/permissions'));
  });
});
