import type { ExpoConfig } from 'expo/config';
import { AndroidConfig } from 'expo/config-plugins';

import appJson from '../../app.json';

const POST_NOTIFICATIONS = 'android.permission.POST_NOTIFICATIONS';
const NEVER_DECLARED = [
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
];

const config = appJson.expo as unknown as ExpoConfig;

/** An Android manifest with no permissions, as the prebuild starts from. */
function emptyManifest(): AndroidConfig.Manifest.AndroidManifest {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      queries: [],
    },
  };
}

// The recording notification needs POST_NOTIFICATIONS on Android 13+ (CTZ-33, D-88, LLD §5.1).
describe('Android notification permission in app.json (CTZ-33, D-88)', () => {
  it('lists POST_NOTIFICATIONS in android.permissions', () => {
    expect(AndroidConfig.Permissions.getAndroidPermissions(config)).toContain(POST_NOTIFICATIONS);
  });

  it('adds it to the manifest as a uses-permission', () => {
    const manifest = AndroidConfig.Permissions.setAndroidPermissions(config, emptyManifest());

    expect(AndroidConfig.Permissions.getPermissions(manifest)).toContain(POST_NOTIFICATIONS);
  });

  it('declares nothing else: no background location, camera or microphone', () => {
    const declared = AndroidConfig.Permissions.getAndroidPermissions(config);
    const manifest = AndroidConfig.Permissions.setAndroidPermissions(config, emptyManifest());

    expect(declared).toEqual([POST_NOTIFICATIONS]);
    for (const permission of NEVER_DECLARED) {
      expect(declared).not.toContain(permission);
      expect(AndroidConfig.Permissions.getPermissions(manifest)).not.toContain(permission);
    }
  });
});
