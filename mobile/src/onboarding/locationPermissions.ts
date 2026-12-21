import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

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

  if (!input.servicesEnabled) {
    return {
      level: 'services_disabled',
      foregroundGranted,
      canAskAgain: input.foregroundCanAskAgain,
      servicesEnabled: false,
    };
  }

  if (foregroundGranted) {
    return {
      level: 'granted',
      foregroundGranted: true,
      canAskAgain: true,
      servicesEnabled: true,
    };
  }

  if (input.foregroundStatus === Location.PermissionStatus.DENIED) {
    return {
      level: 'denied',
      foregroundGranted: false,
      canAskAgain: input.foregroundCanAskAgain,
      servicesEnabled: true,
    };
  }

  return {
    level: 'undetermined',
    foregroundGranted: false,
    canAskAgain: input.foregroundCanAskAgain,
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
    const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
    if (!servicesEnabled) {
      const current = await readLocationPermissionsSnapshot();
      return {
        snapshot: { ...current, level: 'services_disabled', servicesEnabled: false },
        error: null,
      };
    }

    const foreground = await Location.requestForegroundPermissionsAsync();
    return {
      snapshot: derivePermissionSnapshot({
        foregroundStatus: foreground.status,
        foregroundCanAskAgain: foreground.canAskAgain ?? false,
        servicesEnabled: true,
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
