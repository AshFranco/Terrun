import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type LocationPermissionLevel =
  'checking' | 'undetermined' | 'granted' | 'denied' | 'services_disabled';

export type LocationPermissionSnapshot = {
  level: LocationPermissionLevel;
  foregroundGranted: boolean;
  canAskAgain: boolean;
  servicesEnabled: boolean;
};

export type LocationPermissionRequestResult = {
  snapshot: LocationPermissionSnapshot;
  error: 'request_failed' | null;
};

export type EnableDeviceLocationResult = 'enabled' | 'dismissed' | 'opened_settings' | 'failed';

const ANDROID_LOCATION_SOURCE_SETTINGS_ACTION = 'android.settings.LOCATION_SOURCE_SETTINGS';

type RawPermissionInputs = {
  foregroundStatus: Location.PermissionStatus;
  foregroundCanAskAgain: boolean;
  servicesEnabled: boolean;
};

const ONBOARDING_COMPLETED_KEY = 'terrun.permissions_onboarding_v1';

export const CHECKING_PERMISSION_SNAPSHOT: LocationPermissionSnapshot = {
  level: 'checking',
  foregroundGranted: false,
  canAskAgain: true,
  servicesEnabled: true,
};

const FALLBACK_UNDETERMINED_SNAPSHOT: LocationPermissionSnapshot = {
  level: 'undetermined',
  foregroundGranted: false,
  canAskAgain: true,
  servicesEnabled: true,
};

/**
 * Pure state resolver for P-06 (`CTZ-46`, `RF-06`, `D-53`, `D-61`).
 * Foreground location ("while using the app") + GPS enabled is sufficient because Android tracks
 * with a foreground service notification (`isAndroidBackgroundLocationEnabled: false`).
 */
export function derivePermissionSnapshot(input: RawPermissionInputs): LocationPermissionSnapshot {
  const foregroundGranted = input.foregroundStatus === Location.PermissionStatus.GRANTED;

  // Distinguish missing app permission from disabled device location services: if the runner has
  // not granted Terrun's foreground permission yet, report `undetermined` or `denied` first so the
  // UI asks for the app permission (via P-06) rather than claiming only device GPS is off.
  if (!foregroundGranted) {
    if (input.foregroundStatus === Location.PermissionStatus.DENIED) {
      return {
        level: 'denied',
        foregroundGranted: false,
        canAskAgain: input.foregroundCanAskAgain,
        servicesEnabled: input.servicesEnabled,
      };
    }

    return {
      level: 'undetermined',
      foregroundGranted: false,
      canAskAgain: input.foregroundCanAskAgain,
      servicesEnabled: input.servicesEnabled,
    };
  }

  if (!input.servicesEnabled) {
    return {
      level: 'services_disabled',
      foregroundGranted: true,
      canAskAgain: true,
      servicesEnabled: false,
    };
  }

  return {
    level: 'granted',
    foregroundGranted: true,
    canAskAgain: true,
    servicesEnabled: true,
  };
}

/**
 * Passive check on mount or AppState resume.
 * Never triggers a native OS dialog and never calls `getBackgroundPermissionsAsync`
 * (which throws `NoPermissionInManifestException` under `D-53`).
 */
export async function readLocationPermissionsSnapshot(): Promise<LocationPermissionSnapshot> {
  try {
    const [foreground, servicesEnabled] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.hasServicesEnabledAsync().catch(() => true),
    ]);

    return derivePermissionSnapshot({
      foregroundStatus: foreground.status,
      foregroundCanAskAgain: foreground.canAskAgain ?? true,
      servicesEnabled,
    });
  } catch {
    return FALLBACK_UNDETERMINED_SNAPSHOT;
  }
}

/**
 * OS foreground permission request triggered ONLY after the runner accepts the P-06 disclosure.
 * Per `D-53` and `D-61`, Terrun uses a foreground service notification while recording and never
 * requests `ACCESS_BACKGROUND_LOCATION`.
 */
export async function requestLocationPermissionsFlow(): Promise<LocationPermissionRequestResult> {
  try {
    const foreground = await Location.requestForegroundPermissionsAsync();
    const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);

    return {
      snapshot: derivePermissionSnapshot({
        foregroundStatus: foreground.status,
        foregroundCanAskAgain: foreground.canAskAgain ?? false,
        servicesEnabled,
      }),
      error: null,
    };
  } catch {
    const fallback = await readLocationPermissionsSnapshot();
    return {
      snapshot: fallback,
      error: 'request_failed',
    };
  }
}

function isUserDismissedLocationSettingsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as { code?: unknown; message?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code : '';
  const message = typeof candidate.message === 'string' ? candidate.message : '';

  return (
    code === 'ERR_LOCATION_SETTINGS_UNSATISFIED' ||
    code === 'E_LOCATION_SETTINGS_UNSATISFIED' ||
    /unsatisfied device settings|settings unsatisfied/i.test(message)
  );
}

/**
 * Opens the operating system's Location Services toggle screen on Android
 * (`android.settings.LOCATION_SOURCE_SETTINGS`), falling back to app settings when unavailable.
 */
export async function openLocationSourceSettings(
  platformOs: string = Platform.OS,
): Promise<boolean> {
  if (platformOs === 'android' && typeof Linking.sendIntent === 'function') {
    try {
      await Linking.sendIntent(ANDROID_LOCATION_SOURCE_SETTINGS_ACTION);
      return true;
    } catch {
      // Fall back to `openDeviceSettings` on restricted OEM builds.
    }
  }

  return openDeviceSettings();
}

/**
 * Explicitly triggered ONLY when the runner taps a warning banner/button while foreground app
 * permission is already granted (`foregroundGranted === true`) and device location is turned off.
 *
 * On Android, invokes `Location.enableNetworkProviderAsync()` (`ResolvableApiException`) to show
 * the native in-app system modal without leaving Terrun. If the runner taps «No, gracias», returns
 * `'dismissed'` without looping (`DEF-002`) or forcing Settings open. Falls back to Android's
 * system Location screen if the native resolution dialog is unavailable.
 */
export async function enableDeviceLocationServices(
  platformOs: string = Platform.OS,
): Promise<EnableDeviceLocationResult> {
  if (platformOs === 'android' && typeof Location.enableNetworkProviderAsync === 'function') {
    try {
      await Location.enableNetworkProviderAsync();
      const enabled = await Location.hasServicesEnabledAsync().catch(() => true);
      if (enabled) {
        return 'enabled';
      }

      return (await openLocationSourceSettings(platformOs)) ? 'opened_settings' : 'failed';
    } catch (error) {
      const enabled = await Location.hasServicesEnabledAsync().catch(() => false);
      if (enabled) {
        return 'enabled';
      }

      if (isUserDismissedLocationSettingsError(error)) {
        return 'dismissed';
      }

      return (await openLocationSourceSettings(platformOs)) ? 'opened_settings' : 'failed';
    }
  }

  return (await openLocationSourceSettings(platformOs)) ? 'opened_settings' : 'failed';
}

export async function openDeviceSettings(): Promise<boolean> {
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

export async function hasCompletedPermissionsOnboarding(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ONBOARDING_COMPLETED_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function markPermissionsOnboardingCompleted(): Promise<void> {
  try {
    await SecureStore.setItemAsync(ONBOARDING_COMPLETED_KEY, '1');
  } catch {
    // Non-critical preference: never block navigation if SecureStore fails
  }
}
