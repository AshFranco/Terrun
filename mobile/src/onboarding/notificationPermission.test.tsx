import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppState, PermissionsAndroid, Platform, type AppStateStatus } from 'react-native';

import { t } from '@/i18n';

import { NotificationPermissionCard } from './NotificationPermissionCard';
import {
  readNotificationPermission,
  requestNotificationPermission,
} from './notificationPermission';

const mockMemory = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockMemory.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockMemory.set(key, value);
  },
}));

const mockOpenSettings = jest.fn(async () => undefined);
jest.mock('expo-linking', () => ({ openSettings: () => mockOpenSettings() }));

const { GRANTED, DENIED, NEVER_ASK_AGAIN } = PermissionsAndroid.RESULTS;
let check: jest.SpyInstance;
let request: jest.SpyInstance;

function runOn(os: 'android' | 'ios', version: number): void {
  jest.replaceProperty(Platform, 'OS', os);
  Object.defineProperty(Platform, 'Version', { configurable: true, get: () => version });
}

beforeEach(() => {
  jest.restoreAllMocks();
  mockOpenSettings.mockClear();
  mockMemory.clear();
  runOn('android', 33);
  check = jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
  request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(DENIED);
});

describe('notification permission (CTZ-33, D-53, D-88)', () => {
  it.each([
    ['android', 32],
    ['ios', 33],
  ] as const)('needs no permission on %s %i', async (os, version) => {
    runOn(os, version);

    expect(await readNotificationPermission()).toBe('not_required');
    expect((await requestNotificationPermission()).level).toBe('not_required');
    expect(check).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [GRANTED, 'granted'],
    [DENIED, 'denied'],
    [NEVER_ASK_AGAIN, 'blocked'],
  ] as const)('maps the answer %s to %s', async (answer, level) => {
    request.mockResolvedValue(answer);

    expect(await requestNotificationPermission()).toEqual({ level, error: null });
  });

  it('remembers a denial, and forgets it once Android grants the permission', async () => {
    expect(await readNotificationPermission()).toBe('undetermined');
    await requestNotificationPermission();
    expect(await readNotificationPermission()).toBe('denied');

    check.mockResolvedValue(true);
    expect(await readNotificationPermission()).toBe('granted');
  });
});

describe('P-06 notification card (CTZ-33, Diana, #247, 29/12)', () => {
  const onError = jest.fn();
  beforeEach(() => onError.mockClear());

  it('explains the notification before opening the Android dialog', async () => {
    render(<NotificationPermissionCard onError={onError} />);

    expect(await screen.findByText(t('onboarding.permissions.notifications.body'))).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });

  it('shows only the granted state after allowing', async () => {
    request.mockResolvedValue(GRANTED);
    render(<NotificationPermissionCard onError={onError} />);

    fireEvent.press(await screen.findByTestId('permissions-notifications-allow'));

    expect(await screen.findByText('Notificaciones activadas')).toBeTruthy();
    expect(screen.queryByText('Activa las notificaciones')).toBeNull();
  });

  it('offers to retry after a denial', async () => {
    render(<NotificationPermissionCard onError={onError} />);
    fireEvent.press(await screen.findByTestId('permissions-notifications-allow'));

    expect(await screen.findByText('Notificaciones desactivadas')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(screen.queryByTestId('permissions-notifications-later')).toBeNull();
  });

  it('sends to the settings when Android no longer asks, and refreshes on return', async () => {
    let onChange: ((state: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      onChange = listener;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    request.mockResolvedValue(NEVER_ASK_AGAIN);
    render(<NotificationPermissionCard onError={onError} />);
    fireEvent.press(await screen.findByTestId('permissions-notifications-allow'));
    fireEvent.press(await screen.findByTestId('permissions-notifications-settings'));
    await waitFor(() => expect(mockOpenSettings).toHaveBeenCalledTimes(1));

    check.mockResolvedValue(true);
    await act(async () => onChange?.('active'));

    expect(await screen.findByTestId('permissions-notifications-granted')).toBeTruthy();
  });

  it('hides for this visit with «Más tarde», without asking', async () => {
    render(<NotificationPermissionCard onError={onError} />);

    fireEvent.press(await screen.findByRole('button', { name: 'Más tarde' }));

    expect(screen.queryByTestId('permissions-notifications-card')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it('reports that the dialog could not open', async () => {
    request.mockRejectedValue(new Error('no activity'));
    render(<NotificationPermissionCard onError={onError} />);

    fireEvent.press(await screen.findByTestId('permissions-notifications-allow'));

    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(t('onboarding.permissions.errors.requestFailed')),
    );
  });
});
