import path from 'node:path';

import type { ExpoConfig } from 'expo/config';
import { AndroidConfig, compileModsAsync, withPlugins } from 'expo/config-plugins';

import appJson from '../../app.json';

type PluginEntry = string | [string, Record<string, unknown>];

function findPluginOptions(
  plugins: readonly PluginEntry[],
  pluginName: string,
): Record<string, unknown> | undefined {
  for (const entry of plugins) {
    if (Array.isArray(entry) && entry[0] === pluginName) {
      return entry[1];
    }
  }
  return undefined;
}

describe('app.json permission minimization security checks (Law 172-13, D-53, D-55)', () => {
  const plugins = appJson.expo.plugins as unknown as readonly PluginEntry[];

  it('evaluates all app.json plugins without camera, microphone, or background location permissions', async () => {
    const pickerOptions = findPluginOptions(plugins, 'expo-image-picker');
    expect(pickerOptions).toBeDefined();
    expect(pickerOptions?.cameraPermission).toBe(false);
    expect(pickerOptions?.microphonePermission).toBe(false);
    expect(typeof pickerOptions?.photosPermission).toBe('string');

    const locationOptions = findPluginOptions(plugins, 'expo-location');
    expect(locationOptions).toBeDefined();
    expect(locationOptions?.isAndroidBackgroundLocationEnabled).toBe(false);
    expect(locationOptions?.isIosBackgroundLocationEnabled).toBe(false);

    const projectRoot = path.resolve(__dirname, '../..');
    const baseConfig = {
      ...appJson.expo,
      _internal: { projectRoot },
    } as unknown as ExpoConfig;

    const withPluginMods = withPlugins(baseConfig, appJson.expo.plugins as never);
    const evaluated = await compileModsAsync(withPluginMods, {
      projectRoot,
      platforms: ['ios', 'android'],
      introspect: true,
    });

    // iOS Info.plist: Spanish gallery + when-in-use location only, never camera or microphone
    expect(evaluated.ios?.infoPlist?.NSPhotoLibraryUsageDescription).toBe(
      pickerOptions?.photosPermission,
    );
    expect(evaluated.ios?.infoPlist?.NSCameraUsageDescription).toBeUndefined();
    expect(evaluated.ios?.infoPlist?.NSMicrophoneUsageDescription).toBeUndefined();

    // Android manifest: foreground location only, camera & microphone explicitly removed via tools:node="remove"
    const androidPermissions = evaluated.android?.permissions ?? [];
    expect(androidPermissions).not.toContain('android.permission.RECORD_AUDIO');
    expect(androidPermissions).not.toContain('android.permission.CAMERA');
    expect(androidPermissions).not.toContain('android.permission.ACCESS_BACKGROUND_LOCATION');

    type ManifestPermissionEntry = {
      $: { 'android:name': string; 'tools:node'?: string };
    };
    const manifestUsesPermissions =
      (
        evaluated as ExpoConfig & {
          _internal?: {
            modResults?: {
              android?: {
                manifest?: { manifest?: { 'uses-permission'?: ManifestPermissionEntry[] } };
              };
            };
          };
        }
      )._internal?.modResults?.android?.manifest?.manifest?.['uses-permission'] ?? [];

    const grantedManifestPermissions = manifestUsesPermissions
      .filter((entry) => entry.$['tools:node'] !== 'remove')
      .map((entry) => entry.$['android:name']);
    const removedManifestPermissions = manifestUsesPermissions
      .filter((entry) => entry.$['tools:node'] === 'remove')
      .map((entry) => entry.$['android:name']);

    expect(grantedManifestPermissions).not.toContain('android.permission.RECORD_AUDIO');
    expect(grantedManifestPermissions).not.toContain('android.permission.CAMERA');
    expect(grantedManifestPermissions).not.toContain(
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    );
    expect(removedManifestPermissions).toEqual(
      expect.arrayContaining(['android.permission.RECORD_AUDIO', 'android.permission.CAMERA']),
    );
  });

  it('removes the draw-over-other-apps permission that the Expo template declares', async () => {
    const projectRoot = path.resolve(__dirname, '../..');
    const baseConfig = {
      ...appJson.expo,
      _internal: { projectRoot },
    } as unknown as ExpoConfig;

    // expo prebuild applies blockedPermissions with this same plugin
    const evaluated = await compileModsAsync(
      AndroidConfig.Permissions.withInternalBlockedPermissions(baseConfig),
      { projectRoot, platforms: ['android'], introspect: true },
    );

    const manifest = (
      evaluated as ExpoConfig & {
        _internal?: {
          modResults?: { android?: { manifest?: AndroidConfig.Manifest.AndroidManifest } };
        };
      }
    )._internal?.modResults?.android?.manifest;
    const overlayEntries = (manifest?.manifest['uses-permission'] ?? []).filter(
      (entry) => entry.$['android:name'] === 'android.permission.SYSTEM_ALERT_WINDOW',
    );

    expect(overlayEntries).toEqual([
      { $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW', 'tools:node': 'remove' } },
    ]);
  });

  it('keeps app data out of Android backups: unsent runs hold the full GPS route', () => {
    // Expo turns backups on when app.json says nothing
    expect(AndroidConfig.AllowBackup.getAllowBackup(appJson.expo as unknown as ExpoConfig)).toBe(
      false,
    );
  });
});
