import { act, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import * as apiModule from '@/api';
import { queryClient } from '@/api';
import { sessionStore } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import SettingsLayout from '../../app/settings/_layout';
import EditProfileScreen from '../../app/settings/profile';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: { manipulate: jest.fn() },
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn(),
}));

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': () => <Text>Bienvenida</Text>,
  '(auth)/login': () => <Text>Login</Text>,
  '(auth)/register': () => <Text>Registro</Text>,
  '(auth)/verify-email': () => <Text>Verificar</Text>,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text>Mapa</Text>,
  'settings/_layout': SettingsLayout,
  'settings/profile': EditProfileScreen,
};

describe('P-17 route protection & auth-gated query security', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('redirects unauthenticated deep links to /settings/profile to welcome without calling GET /me', async () => {
    const getSpy = jest.spyOn(apiModule.apiClient, 'get');

    const view = renderRouter(routes, { initialUrl: '/settings/profile' });

    await waitFor(() => {
      expect(view.getPathname()).toBe('/welcome');
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('redirects expired-session deep links to /settings/profile directly to login without calling GET /me', async () => {
    await act(async () => {
      await sessionStore.getState().clearSession('expired');
    });
    const getSpy = jest.spyOn(apiModule.apiClient, 'get');

    const view = renderRouter(routes, { initialUrl: '/settings/profile' });

    await waitFor(() => {
      expect(view.getPathname()).toBe('/login');
    });

    expect(getSpy).not.toHaveBeenCalled();
    view.unmount();
  });
});
