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
      servicesEnabled: false,
    });

    expect(result.level).toBe('services_disabled');
    expect(result.servicesEnabled).toBe(false);
  });

  it('returns granted with foreground permission + GPS enabled (D-53, D-61)', () => {
    const granted = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.GRANTED,
      foregroundCanAskAgain: true,
      servicesEnabled: true,
    });
    expect(granted.level).toBe('granted');
    expect(granted.foregroundGranted).toBe(true);
  });

  it('distinguishes denied from undetermined foreground permissions', () => {
    const denied = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.DENIED,
      foregroundCanAskAgain: false,
      servicesEnabled: true,
    });
    expect(denied.level).toBe('denied');
    expect(denied.canAskAgain).toBe(false);

    const undetermined = derivePermissionSnapshot({
      foregroundStatus: Location.PermissionStatus.UNDETERMINED,
      foregroundCanAskAgain: true,
      servicesEnabled: true,
    });
    expect(undetermined.level).toBe('undetermined');
  });
});

describe('locationPermissions async helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reads current status passively without invoking request* or background permission APIs', async () => {
    mockedLocation.getForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.UNDETERMINED,
      canAskAgain: true,
      granted: false,
      expires: 'never',
    });
    mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);

    const snapshot = await readLocationPermissionsSnapshot();

    expect(snapshot.level).toBe('undetermined');
    expect(mockedLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.getBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('reaches granted even when getBackgroundPermissionsAsync throws NoPermissionInManifestException (D-53)', async () => {
    mockedLocation.getBackgroundPermissionsAsync.mockRejectedValue(
      new Error('NoPermissionInManifestException: ACCESS_BACKGROUND_LOCATION is not in manifest'),
    );
    mockedLocation.requestBackgroundPermissionsAsync.mockRejectedValue(
      new Error('NoPermissionInManifestException: ACCESS_BACKGROUND_LOCATION is not in manifest'),
    );
    mockedLocation.getForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.GRANTED,
      canAskAgain: true,
      granted: true,
      expires: 'never',
    });
    mockedLocation.hasServicesEnabledAsync.mockResolvedValue(true);

    const passive = await readLocationPermissionsSnapshot();
    expect(passive.level).toBe('granted');

    mockedLocation.requestForegroundPermissionsAsync.mockResolvedValue({
      status: Location.PermissionStatus.GRANTED,
      canAskAgain: true,
      granted: true,
      expires: 'never',
    });

    const requested = await requestLocationPermissionsFlow();
    expect(requested.error).toBeNull();
    expect(requested.snapshot.level).toBe('granted');
    expect(mockedLocation.getBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('recovers safely as undetermined if passive read throws', async () => {
    mockedLocation.getForegroundPermissionsAsync.mockRejectedValue(new Error('native failure'));

    const snapshot = await readLocationPermissionsSnapshot();

    expect(snapshot.level).toBe('undetermined');
  });

  it('handles denied and granted foreground requests cleanly without requesting background', async () => {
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

    const grantedResult = await requestLocationPermissionsFlow();
    expect(grantedResult.error).toBeNull();
    expect(grantedResult.snapshot.level).toBe('granted');
    expect(mockedLocation.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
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
