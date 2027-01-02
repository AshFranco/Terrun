import type { SignInResponse } from '@react-native-google-signin/google-signin';
import type { Href } from 'expo-router';
import { Platform, TurboModuleRegistry } from 'react-native';

import { t } from '@/i18n';
import {
  hasCompletedPermissionsOnboarding,
  markPermissionsOnboardingCompleted,
  readLocationPermissionsSnapshot,
} from '@/onboarding';
import type { AuthResponse } from '@/state';

export type GoogleClientConfig = Readonly<{
  webClientId?: string;
  isConfigured: boolean;
}>;

export type GooglePromptResult =
  | { status: 'success'; idToken: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

type GoogleSignInModule = typeof import('@react-native-google-signin/google-signin');

let configuredWebClientId: string | null = null;

function readTrimmedEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Reads the public Google Web OAuth client ID (`CTZ-56`, `D-85`). Never embeds client IDs in source
 * control and never uses the Android OAuth client ID in code (Google matches Android builds by
 * package `com.terrun.app` + EAS keystore SHA-1).
 *
 * The default must stay the literal `process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: Expo inlines
 * only that expression, so reading it through an alias of `process.env` is empty in release builds.
 */
export function readGoogleClientConfig(
  rawWebClientId: string | undefined = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
): GoogleClientConfig {
  const webClientId = readTrimmedEnv(rawWebClientId);
  return {
    webClientId,
    isConfigured: Boolean(webClientId),
  };
}

/**
 * Checks whether the native `RNGoogleSignin` TurboModule is linked in the active binary.
 * Returns `false` in Expo Go and web so auth screens hide the button cleanly instead of throwing
 * `TurboModuleRegistry.getEnforcing('RNGoogleSignin')` at import time.
 */
export function isNativeGoogleSignInAvailable(platformOs: string = Platform.OS): boolean {
  if (platformOs === 'web') {
    return false;
  }
  return TurboModuleRegistry.get('RNGoogleSignin') !== null;
}

/**
 * Normalizes a `@react-native-google-signin/google-signin` response into an OIDC `idToken`,
 * silent cancellation, or a sanitized Spanish error message.
 */
export function extractGoogleIdToken(response: SignInResponse): GooglePromptResult {
  if (response.type !== 'success') {
    return { status: 'cancelled' };
  }

  const idToken = response.data.idToken?.trim();
  if (!idToken) {
    return { status: 'error', message: t('auth.login.googleMissingToken') };
  }

  return { status: 'success', idToken };
}

/**
 * Maps a native Google Sign-In error into silent cancellation or a sanitized Spanish message.
 */
export function mapNativeGoogleSignInError(
  error: unknown,
  codes: Readonly<{ SIGN_IN_CANCELLED: string; IN_PROGRESS: string }>,
): GooglePromptResult {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
  ) {
    const code = (error as { code: string }).code;
    if (code === codes.SIGN_IN_CANCELLED || code === codes.IN_PROGRESS) {
      return { status: 'cancelled' };
    }
  }

  return { status: 'error', message: t('auth.login.googleFailed') };
}

function loadGoogleSignInModule(): GoogleSignInModule {
  // Deferred load: top-level import triggers TurboModuleRegistry.getEnforcing('RNGoogleSignin'),
  // which crashes Expo Go on startup (D-85).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@react-native-google-signin/google-signin') as GoogleSignInModule;
}

/**
 * Triggers native Google Sign-In on Android (or iOS when enabled) without browser redirects
 * (`CTZ-56`, `D-85`). Clears any cached native Google account before prompting so Android always
 * displays the account picker instead of silently re-selecting the previous account.
 */
export async function performNativeGoogleSignIn(webClientId: string): Promise<GooglePromptResult> {
  if (!isNativeGoogleSignInAvailable()) {
    return { status: 'error', message: t('auth.login.googleFailed') };
  }

  const mod = loadGoogleSignInModule();
  try {
    if (configuredWebClientId !== webClientId) {
      mod.GoogleSignin.configure({ webClientId });
      configuredWebClientId = webClientId;
    }

    if (Platform.OS === 'android') {
      await mod.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }

    try {
      await mod.GoogleSignin.signOut();
    } catch {
      // Ignore when no previous native session exists
    }

    const response = await mod.GoogleSignin.signIn();
    return extractGoogleIdToken(response);
  } catch (error) {
    return mapNativeGoogleSignInError(error, mod.statusCodes);
  }
}

/**
 * Best-effort sign-out of the native Google SDK session (on Terrun logout or consent cancellation)
 * so the next sign-in always lets the runner choose an account cleanly.
 */
export async function signOutNativeGoogleSession(): Promise<void> {
  if (!isNativeGoogleSignInAvailable()) {
    return;
  }

  try {
    const mod = loadGoogleSignInModule();
    await mod.GoogleSignin.signOut();
  } catch {
    // Ignore native cleanup errors
  }
}

/**
 * Chooses the destination after Google Sign-In: skips P-06 (`/onboarding/permissions`) when the
 * runner already completed it or already granted OS foreground location permission + GPS.
 * A new account goes first through the optional profile step, which leads to P-06.
 */
export async function resolvePostGoogleSignInRoute(
  session: AuthResponse,
  isNewAccount = false,
): Promise<Href> {
  if (!session.user.isEmailVerified) {
    return '/(auth)/verify-email';
  }

  if (isNewAccount) {
    return '/onboarding/profile' as Href;
  }

  if (await hasCompletedPermissionsOnboarding()) {
    return '/(tabs)/map';
  }

  const locationSnapshot = await readLocationPermissionsSnapshot();
  if (locationSnapshot.level === 'granted') {
    await markPermissionsOnboardingCompleted();
    return '/(tabs)/map';
  }

  return '/onboarding/permissions' as Href;
}

/** Test-only helper to reset the cached `GoogleSignin.configure` state between specs. */
export function resetGoogleSignInConfigCacheForTests(): void {
  configuredWebClientId = null;
}
