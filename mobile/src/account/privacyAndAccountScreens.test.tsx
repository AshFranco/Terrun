import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React from 'react';
import { Alert } from 'react-native';

import * as apiModule from '@/api';
import { ApiError, createAppQueryClient, type PrivacyZone } from '@/api';
import { es } from '@/i18n';
import { circlePolygon } from '@/privacy/circle';
import { sessionStore } from '@/state';

import AccountScreen from '../../app/settings/account';
import PrivacyZonesScreen from '../../app/settings/privacy-zones';

const mockFile = { exists: false, uri: 'file:///cache/terrun-mis-datos.zip', delete: jest.fn() };
const mockMapProps: { onViewportChange?: (view: unknown) => void } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-file-system', () => ({
  File: Object.assign(
    jest.fn(() => mockFile),
    { downloadFileAsync: jest.fn() },
  ),
  Paths: { cache: 'cache' },
}));

jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('@/map/base', () => ({
  BaseMap: (props: typeof mockMapProps) => {
    mockMapProps.onViewportChange = props.onViewportChange;
    return null;
  },
  DEFAULT_MAP_CENTER: [-69.93, 18.46],
  isNativeMapLibreAvailable: () => false,
  loadMapLibreModule: jest.fn(),
}));

const SESSION = {
  accessToken: 'access-1',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'refresh-1',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: '01937c6a-4444-7000-8000-000000000004',
    email: 'corredor@terrun.test',
    displayName: 'Corredor',
    handle: 'corredor.sd',
    isEmailVerified: true,
    role: 'runner' as const,
  },
};
const ME = { user: SESSION.user, profile: { handle: 'corredor.sd' } };
const ZONE: PrivacyZone = {
  id: 'z1',
  name: 'Casa',
  lat: 18.46,
  lon: -69.93,
  radiusM: 200,
  createdAt: '2026-12-31T12:00:00Z',
};

function mockGet(responses: Record<string, unknown>) {
  return jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path) => responses[path]);
}

function renderWithClient(element: React.JSX.Element) {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  return render(<QueryClientProvider client={qc}>{element}</QueryClientProvider>);
}

function pressDestructive(alert: jest.SpyInstance) {
  const buttons = alert.mock.calls.at(-1)[2] as { style?: string; onPress?: () => void }[];
  act(() => buttons.find((button) => button.style === 'destructive')!.onPress!());
}

beforeEach(async () => {
  jest.restoreAllMocks();
  mockFile.exists = false;
  mockFile.delete.mockClear();
  await sessionStore.getState().setSession(SESSION);
});

afterEach(() => sessionStore.getState().clearSession('none'));

describe('CTZ-79 PrivacyZonesScreen (P-31)', () => {
  const EMPTY = { '/api/v1/me/privacy-zones': [], '/api/v1/me/blocked-users': [] };

  it('saves the center of the map, only from close enough and with a name', async () => {
    mockGet(EMPTY);
    const post = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(ZONE);
    renderWithClient(<PrivacyZonesScreen />);
    fireEvent.press(await screen.findByTestId('privacy-zones-add'));

    act(() => mockMapProps.onViewportChange!({ center: [-69.95, 18.47], zoom: 12 }));
    expect(screen.getByText(es.privacy.zones.zoomHint)).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('privacy-zone-name'), ' Casa ');
    fireEvent.press(screen.getByTestId('privacy-zone-save'));
    expect(post).not.toHaveBeenCalled();

    act(() => mockMapProps.onViewportChange!({ center: [-69.95, 18.47], zoom: 16 }));
    fireEvent.press(screen.getByTestId('privacy-zone-radius-500'));
    fireEvent.press(screen.getByTestId('privacy-zone-save'));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/me/privacy-zones', {
        name: 'Casa',
        lon: -69.95,
        lat: 18.47,
        radiusM: 500,
      }),
    );
    expect(await screen.findByTestId('privacy-zones-empty')).toBeTruthy();
  });

  it('asks before deleting a zone', async () => {
    mockGet({ ...EMPTY, '/api/v1/me/privacy-zones': [ZONE] });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const remove = jest.spyOn(apiModule.apiClient, 'delete').mockResolvedValue(undefined);
    renderWithClient(<PrivacyZonesScreen />);

    fireEvent.press(await screen.findByTestId('privacy-zone-z1-delete'));
    expect(remove).not.toHaveBeenCalled();
    pressDestructive(alert);

    await waitFor(() => expect(remove).toHaveBeenCalledWith('/api/v1/me/privacy-zones/z1'));
  });

  it('stops offering new zones at the limit and unblocks a runner', async () => {
    mockGet({
      '/api/v1/me/privacy-zones': [1, 2, 3, 4, 5].map((n) => ({ ...ZONE, id: `z${n}` })),
      '/api/v1/me/blocked-users': [{ id: 'u1', displayName: 'Ana', handle: 'ana.run' }],
    });
    const remove = jest.spyOn(apiModule.apiClient, 'delete').mockResolvedValue(undefined);
    renderWithClient(<PrivacyZonesScreen />);

    expect(await screen.findByTestId('privacy-zones-full')).toBeTruthy();
    expect(screen.queryByTestId('privacy-zones-add')).toBeNull();
    fireEvent.press(await screen.findByTestId('blocked-u1-unblock'));

    await waitFor(() => expect(remove).toHaveBeenCalledWith('/api/v1/users/u1/block'));
  });

  it('draws a closed circle of the chosen radius', () => {
    const ring = circlePolygon([-69.93, 18.46], 200).geometry.coordinates[0]!;

    expect(ring[0]).toEqual(ring.at(-1));
    expect(
      ((ring[0]![0]! + 69.93) * Math.cos((18.46 * Math.PI) / 180) * 111_195) / 200,
    ).toBeCloseTo(1, 3);
  });
});

describe('CTZ-79 AccountScreen (P-32)', () => {
  const NEW_PASSWORD = 'otra-clave-larga';

  async function fillPasswords(current: string) {
    fireEvent.changeText(await screen.findByTestId('account-current-password'), current);
    fireEvent.changeText(screen.getByTestId('account-new-password'), NEW_PASSWORD);
    fireEvent.changeText(screen.getByTestId('account-confirm-password'), NEW_PASSWORD);
    fireEvent.press(screen.getByTestId('account-change-password'));
  }

  it('changes the password and keeps this phone signed in with the new session', async () => {
    mockGet({ '/api/v1/me': ME });
    const put = jest
      .spyOn(apiModule.apiClient, 'put')
      .mockResolvedValue({ ...SESSION, accessToken: 'access-2' });
    renderWithClient(<AccountScreen />);

    await fillPasswords('clave-actual-1');

    expect(await screen.findByText(es.account.password.saved)).toBeTruthy();
    expect(put).toHaveBeenCalledWith(
      '/api/v1/me/password',
      expect.objectContaining({ currentPassword: 'clave-actual-1', newPassword: NEW_PASSWORD }),
    );
    expect(sessionStore.getState().accessToken).toBe('access-2');
    expect(screen.getByTestId('account-new-password').props.value).toBe('');
  });

  it.each([
    [400, 'VALIDATION_ERROR', { currentPassword: ['x'] }, es.account.password.currentWrong],
    [400, 'VALIDATION_ERROR', { newPassword: ['x'] }, es.auth.validation.passwordRejected],
    [422, 'BUSINESS_RULE_VIOLATION', undefined, es.account.password.noPassword],
  ] as const)('explains a %s %s', async (status, code, fieldErrors, message) => {
    mockGet({ '/api/v1/me': ME });
    jest
      .spyOn(apiModule.apiClient, 'put')
      .mockRejectedValue(new ApiError({ status, code, fieldErrors: fieldErrors as never }));
    renderWithClient(<AccountScreen />);

    await fillPasswords('clave-actual-1');

    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('shares the data and erases the file, also when sharing fails', async () => {
    mockGet({ '/api/v1/me': ME });
    jest.mocked(File.downloadFileAsync).mockImplementation(async () => {
      mockFile.exists = true;
      return mockFile as never;
    });
    jest.mocked(Sharing.shareAsync).mockRejectedValue(new Error('no app'));
    renderWithClient(<AccountScreen />);

    fireEvent.press(await screen.findByTestId('account-export'));

    expect(await screen.findByText(es.account.export.failed)).toBeTruthy();
    expect(File.downloadFileAsync).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/me/export'),
      mockFile,
      { headers: { Authorization: 'Bearer access-1' } },
    );
    expect(mockFile.delete).toHaveBeenCalledTimes(1);
  });

  it('deletes the account only with the exact handle and after confirming', async () => {
    mockGet({ '/api/v1/me': ME });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const request = jest.spyOn(apiModule.apiClient, 'request').mockResolvedValue(undefined);
    renderWithClient(<AccountScreen />);

    fireEvent.changeText(await screen.findByTestId('account-delete-handle'), 'otro');
    fireEvent.press(screen.getByTestId('account-delete'));
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe exactamente corredor.sd.')).toBeTruthy();

    fireEvent.changeText(screen.getByTestId('account-delete-handle'), '@Corredor.sd');
    fireEvent.changeText(screen.getByTestId('account-delete-password'), 'clave-actual-1');
    fireEvent.press(screen.getByTestId('account-delete'));
    expect(request).not.toHaveBeenCalled();
    pressDestructive(alert);

    await waitFor(() => expect(sessionStore.getState().status).toBe('unauthenticated'));
    expect(request).toHaveBeenCalledWith('/api/v1/me', {
      method: 'DELETE',
      body: { handle: 'corredor.sd', password: 'clave-actual-1' },
    });
  });
});
