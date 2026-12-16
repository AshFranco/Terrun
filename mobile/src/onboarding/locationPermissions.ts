import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

export type LocationPermissionLevel =
  'checking' | 'undetermined' | 'foreground_only' | 'granted' | 'denied' | 'services_disabled';

export type LocationPermissionSnapshot = {
  level: LocationPermissionLevel;
  foregroundGranted: boolean;
  backgroundGranted: boolean;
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
  backgroundStatus: Location.PermissionStatus;
  backgroundCanAskAgain: boolean;
  servicesEnabled: boolean;
};

const ONBOARDING_COMPLETED_KEY = 'terrun.permissions_onboarding_v1';

export const CHECKING_PERMISSION_SNAPSHOT: LocationPermissionSnapshot = {
  level: 'checking',
  foregroundGranted: false,
  backgroundGranted: false,
  canAskAgain: true,
  servicesEnabled: true,
};

const FALLBACK_UNDETERMINED_SNAPSHOT: LocationPermissionSnapshot = {
  level: 'undetermined',
  foregroundGranted: false,
  backgroundGranted: false,
  canAskAgain: true,
  servicesEnabled: true,
};

/**
 * Pure state resolver for P-06 (`CTZ-46`, `RF-06`).
 * Keeps all permission transitions deterministic and guarantees denying permission never throws.
 */
export function derivePermissionSnapshot(input: RawPermissionInputs): LocationPermissionSnapshot {
  const foregroundGranted = input.foregroundStatus === Location.PermissionStatus.GRANTED;
  const backgroundGranted = input.backgroundStatus === Location.PermissionStatus.GRANTED;

  if (!input.servicesEnabled) {
    return {
      level: 'services_disabled',
      foregroundGranted,
      backgroundGranted,
      canAskAgain: input.foregroundCanAskAgain,
      servicesEnabled: false,
    };
  }

  if (foregroundGranted && backgroundGranted) {
    return {
      level: 'granted',
      foregroundGranted: true,
      backgroundGranted: true,
      canAskAgain: true,
      servicesEnabled: true,
    };
  }

  if (foregroundGranted) {
    return {
      level: 'foreground_only',
      foregroundGranted: true,
      backgroundGranted: false,
      canAskAgain: input.backgroundCanAskAgain,
      servicesEnabled: true,
    };
  }

  if (input.foregroundStatus === Location.PermissionStatus.DENIED) {
    return {
      level: 'denied',
      foregroundGranted: false,
      backgroundGranted: false,
      canAskAgain: input.foregroundCanAskAgain,
      servicesEnabled: true,
    };
  }

  return {
    level: 'undetermined',
    foregroundGranted: false,
    backgroundGranted: false,
    canAskAgain: input.foregroundCanAskAgain,
    servicesEnabled: true,
  };
}

/**
 * Passive check on mount or AppState resume.
 * NEVER triggers a native OS permission dialog before the runner reads the Spanish prominent disclosure.
 */
export async function readLocationPermissionsSnapshot(): Promise<LocationPermissionSnapshot> {
  try {
    const [foreground, background, servicesEnabled] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.getBackgroundPermissionsAsync().catch(() => ({
        status: Location.PermissionStatus.UNDETERMINED,
        canAskAgain: true,
      })),
      Location.hasServicesEnabledAsync().catch(() => true),
    ]);

    return derivePermissionSnapshot({
      foregroundStatus: foreground.status,
      foregroundCanAskAgain: foreground.canAskAgain ?? true,
      backgroundStatus: background.status,
      backgroundCanAskAgain: background.canAskAgain ?? true,
      servicesEnabled,
    });
  } catch {
    return FALLBACK_UNDETERMINED_SNAPSHOT;
  }
}

/**
 * Two-step OS permission request triggered ONLY after the runner explicitly accepts the P-06 disclosure:
 * 1) Foreground location ("While using the app")
 * 2) Background location ("Allow all the time") so GPS survives locked screens during runs (`RF-06`, `RF-13`).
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
    if (foreground.status !== Location.PermissionStatus.GRANTED) {
      return {
        snapshot: derivePermissionSnapshot({
          foregroundStatus: foreground.status,
          foregroundCanAskAgain: foreground.canAskAgain ?? false,
          backgroundStatus: Location.PermissionStatus.DENIED,
          backgroundCanAskAgain: false,
          servicesEnabled: true,
        }),
        error: null,
      };
    }

    let backgroundStatus = Location.PermissionStatus.DENIED;
    let backgroundCanAskAgain = false;
    try {
      const background = await Location.requestBackgroundPermissionsAsync();
      backgroundStatus = background.status;
      backgroundCanAskAgain = background.canAskAgain ?? false;
    } catch {
      backgroundStatus = Location.PermissionStatus.DENIED;
      backgroundCanAskAgain = false;
    }

    return {
      snapshot: derivePermissionSnapshot({
        foregroundStatus: foreground.status,
        foregroundCanAskAgain: foreground.canAskAgain ?? true,
        backgroundStatus,
        backgroundCanAskAgain,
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
