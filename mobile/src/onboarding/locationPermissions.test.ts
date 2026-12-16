import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

import {
  derivePermissionSnapshot,
  hasCompletedPermissionsOnboarding,
  markPermissionsOnboardingCompleted,
  openDeviceSettings,
  readLocationPermissionsSnapshot,
  requestLocationPermissionsFlow,
} from './locationPermissions';

jest.mock('expo-location', () => ({
  PermissionStatus: {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  },
  getForegroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
}));

jest.mock('expo-linking', () => ({
  openSettings: jest.fn(),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

const mockedLocation = jest.mocked(Location);
const mockedLinking = jest.mocked(Linking);
const mockedSecureStore = jest.mocked(SecureStore);

describe('derivePermissionSnapshot', () => {
  it('prioritizes services_disabled when device GPS services are turned off', () => {
    const result = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.GRANTED,
      foregroundCanAskAgain: true,
      backgroundStatus: Location.PermissionStatus.GRANTED,
      backgroundCanAskAgain: true,
      servicesEnabled: false,
    });

    expect(result.level).toBe('services_disabled');
    expect(result.servicesEnabled).toBe(false);
  });

  it('returns granted only when both foreground and background permissions are granted', () => {
    const granted = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.GRANTED,
      foregroundCanAskAgain: true,
      backgroundStatus: Location.PermissionStatus.GRANTED,
      backgroundCanAskAgain: true,
      servicesEnabled: true,
    });
    expect(granted.level).toBe('granted');

    const foregroundOnly = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.GRANTED,
      foregroundCanAskAgain: true,
      backgroundStatus: Location.PermissionStatus.DENIED,
      backgroundCanAskAgain: false,
      servicesEnabled: true,
    });
    expect(foregroundOnly.level).toBe('foreground_only');
    expect(foregroundOnly.canAskAgain).toBe(false);
  });

  it('distinguishes denied from undetermined foreground permissions', () => {
    const denied = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.DENIED,
      foregroundCanAskAgain: false,
      backgroundStatus: Location.PermissionStatus.DENIED,
      backgroundCanAskAgain: false,
      servicesEnabled: true,
    });
    expect(denied.level).toBe('denied');
    expect(denied.canAskAgain).toBe(false);

    const undetermined = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.UNDETERMINED,
      foregroundCanAskAgain: true,
      backgroundStatus: Location.PermissionStatus.UNDETERMINED,
      backgroundCanAskAgain: true,
      servicesEnabled: true,
    });
    expect(undetermined.level).toBe('undetermined');
  });
});

describe('locationPermissions async helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reads current status passively without ever invoking request* dialogs', async () => {
    mockedLocation.getForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
      expires: 'never',
    });
    mockedLocation.getBackgroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
      expires: 'never',
    });
    mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);

    const snapshot = await readLocationPermissionsSnapshot();

    expect(snapshot.level).toBe('undetermined');
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('recovers safely as undetermined if passive read throws', async () => {
    mockedLocation.getForegroundPermissionsAsync.mockRejectedValue(new Error('native failure'));

    const snapshot = await readLocationPermissionsSnapshot();

    expect(snapshot.level).toBe('undetermined');
  });

  it('requests foreground then background when granted, and skips background when foreground is denied', async () => {
    mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);
    mockedLocation.requestForegroundPermissionsAsync.mockResolvedValueOnce({
      status: Location.PermissionStatus.DENIED,
      canAskAgain: false,
      granted: false,
      expires: 'never',
    });

    const deniedResult = await requestLocationPermissionsFlow();
    expect(deniedResult.error).toBeNull();
    expect(deniedResult.snapshot.level).toBe('denied');
    expect(deniedResult.snapshot.canAskAgain).toBe(false);
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();

    mockedLocation.requestForegroundPermissionsAsync.mockResolvedValueOnce({
      status: Location.PermissionStatus.GRANTED,
      canAskAgain: true,
      granted: true,
      expires: 'never',
    });
    mockedLocation.requestBackgroundPermissionsAsync.mockResolvedValueOnce({
      status: Location.PermissionStatus.GRANTED,
      canAskAgain: true,
      granted: true,
      expires: 'never',
    });

    const grantedResult = await requestLocationPermissionsFlow();
    expect(grantedResult.error).toBeNull();
    expect(grantedResult.snapshot.level).toBe('granted');
  });

  it('catches native request exceptions without crashing', async () => {
    mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);
    mockedLocation.requestForegroundPermissionsAsync.mockRejectedValue(new Error('dialog crashed'));
    mockedLocation.getForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
      expires: 'never',
    });
    mockedLocation.getBackgroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
      expires: 'never',
    });

    const result = await requestLocationPermissionsFlow();

    expect(result.error).toBe('request_failed');
    expect(result.snapshot.level).toBe('undetermined');
  });

  it('handles openDeviceSettings and SecureStore errors safely', async () => {
    mockedLinking.openSettings.mockResolvedValueOnce(undefined);
    await expect(openDeviceSettings()).resolves.toBe(true);

    mockedLinking.openSettings.mockRejectedValueOnce(new Error('unavailable'));
    await expect(openDeviceSettings()).resolves.toBe(false);

    mockedSecureStore.getItemAsync.mockResolvedValueOnce('1');
    await expect(hasCompletedPermissionsOnboarding()).resolves.toBe(true);

    mockedSecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore locked'));
    await expect(hasCompletedPermissionsOnboarding()).resolves.toBe(false);

    mockedSecureStore.setItemAsync.mockRejectedValueOnce(new Error('keystore locked'));
    await expect(markPermissionsOnboardingCompleted()).resolves.toBeUndefined();
  });
});
