import type { AuthSessionResult } from 'expo-auth-session';
import { Platform } from 'react-native';

import { t } from '@/i18n';

export type GoogleClientConfig = Readonly<{
  androidClientId?: string;
  iosClientId?: string;
  webClientId?: string;
  isConfigured: boolean;
}>;

export type GooglePromptResult =
  | { status: 'success'; idToken: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

function readTrimmedEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Reads public OAuth client IDs for Google Sign-In (`CTZ-56`, `D-82`). Never embeds credentials in
 * source control; when no client ID is configured for the active platform, `isConfigured` is false
 * so P-03 hides the button cleanly instead of showing a broken action.
 */
export function readGoogleClientConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
  platformOs: string = Platform.OS,
): GoogleClientConfig {
  const androidClientId = readTrimmedEnv(env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID);
  const iosClientId = readTrimmedEnv(env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  const webClientId = readTrimmedEnv(env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);

  let isConfigured = false;
  if (platformOs === 'android') {
    isConfigured = Boolean(androidClientId || webClientId);
  } else if (platformOs === 'ios') {
    isConfigured = Boolean(iosClientId || webClientId);
  } else {
    isConfigured = Boolean(webClientId);
  }

  return {
    androidClientId,
    iosClientId,
    webClientId,
    isConfigured,
  };
}

/**
 * Normalizes an `expo-auth-session` result into an OIDC `idToken`, silent cancellation, or a
 * sanitized Spanish error message.
 */
export function extractGoogleIdToken(result: AuthSessionResult): GooglePromptResult {
  if (result.type === 'cancel' || result.type === 'dismiss') {
    return { status: 'cancelled' };
  }

  if (result.type !== 'success') {
    return { status: 'error', message: t('auth.login.googleFailed') };
  }

  const fromAuth = result.authentication?.idToken?.trim();
  const fromParams =
    typeof result.params?.id_token === 'string' ? result.params.id_token.trim() : undefined;
  const idToken = fromAuth && fromAuth.length > 0 ? fromAuth : fromParams;

  if (!idToken) {
    return { status: 'error', message: t('auth.login.googleMissingToken') };
  }

  return { status: 'success', idToken };
}
