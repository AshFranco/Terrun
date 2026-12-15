import type { SessionStatus, SignOutReason } from '@/state';

export type AuthRedirectTarget =
  '/(auth)/welcome' | '/(auth)/login' | '/(auth)/verify-email' | '/(tabs)/map';

/**
 * Pure routing rule for `CTZ-22` (`RF-05`, `RF-08`, `D-26`):
 * - While hydrating `SecureStore`, hold navigation still.
 * - Unauthenticated users outside `(auth)` go to `/(auth)/login` when a session expired, or `/(auth)/welcome` otherwise.
 * - Authenticated users inside `(auth)` go to `/(tabs)/map`, except `/(auth)/verify-email` (`P-04`). Runners whose email
 *   is not verified yet go to `P-04` instead, right after `POST /auth/register` or a login (`D-26`). The gate decides
 *   this, not the screens: it reacts to the new session before the screens can navigate.
 */
export function resolveAuthRedirect(
  status: SessionStatus,
  segments: readonly string[],
  lastSignOutReason: SignOutReason = 'none',
  isEmailVerified: boolean = true,
): AuthRedirectTarget | null {
  if (status === 'hydrating') {
    return null;
  }

  const rootGroup = segments[0];
  const childSegment = segments[1];
  const inAuthGroup = rootGroup === '(auth)';

  if (status === 'unauthenticated') {
    if (inAuthGroup) {
      return null;
    }
    return lastSignOutReason === 'expired' ? '/(auth)/login' : '/(auth)/welcome';
  }

  if (inAuthGroup) {
    if (childSegment === 'verify-email') {
      return null;
    }
    return isEmailVerified ? '/(tabs)/map' : '/(auth)/verify-email';
  }

  return null;
}
