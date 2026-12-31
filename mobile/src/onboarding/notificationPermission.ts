import * as SecureStore from 'expo-secure-store';
import { PermissionsAndroid, Platform } from 'react-native';

/**
 * `not_required`: iOS, or Android before 13, where the recording notification needs no permission.
 * `blocked`: Android no longer shows its dialog; only the phone settings can turn them on.
 */
export type NotificationPermissionLevel =
  'not_required' | 'undetermined' | 'granted' | 'denied' | 'blocked';

/** Android 13, the first version that asks for `POST_NOTIFICATIONS`. */
const FIRST_ANDROID_API_WITH_PERMISSION = 33;

/**
 * Android only says whether the permission is granted. The last answer is kept to tell «never
 * asked» from «denied»; asking again corrects it if it is out of date.
 */
const LAST_ANSWER_KEY = 'terrun.notification_permission_v1';

function needsPermission(): boolean {
  return Platform.OS === 'android' && Number(Platform.Version) >= FIRST_ANDROID_API_WITH_PERMISSION;
}

async function readLastAnswer(): Promise<'denied' | 'blocked' | null> {
  try {
    const answer = await SecureStore.getItemAsync(LAST_ANSWER_KEY);
    return answer === 'denied' || answer === 'blocked' ? answer : null;
  } catch {
    return null;
  }
}

async function saveLastAnswer(level: NotificationPermissionLevel): Promise<void> {
  try {
    await SecureStore.setItemAsync(LAST_ANSWER_KEY, level);
  } catch {
    // Non-critical: P-06 asks again as if it were the first time
  }
}

/** Passive check: it never opens the Android dialog (D-53). */
export async function readNotificationPermission(): Promise<NotificationPermissionLevel> {
  if (!needsPermission()) {
    return 'not_required';
  }
  try {
    if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) {
      return 'granted';
    }
  } catch {
    return 'undetermined';
  }
  return (await readLastAnswer()) ?? 'undetermined';
}

/** Opens the Android dialog; only after the P-06 card explains it (D-53, CTZ-33). */
export async function requestNotificationPermission(): Promise<{
  level: NotificationPermissionLevel;
  error: 'request_failed' | null;
}> {
  if (!needsPermission()) {
    return { level: 'not_required', error: null };
  }
  try {
    const answer = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    const level: NotificationPermissionLevel =
      answer === PermissionsAndroid.RESULTS.GRANTED
        ? 'granted'
        : answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
          ? 'blocked'
          : 'denied';
    await saveLastAnswer(level);
    return { level, error: null };
  } catch {
    return { level: await readNotificationPermission(), error: 'request_failed' };
  }
}
