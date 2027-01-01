import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guards `patches/expo-task-manager+14.0.9.patch` (CTZ-33). Without it, a location that arrives
 * while the app is still opening makes the library drop its JS receiver 2 s later: Android keeps
 * delivering points, but none reaches the run until the process dies (Galaxy A21s, 1/1/2027;
 * expo/expo#50060). The patch is Expo's own fix (expo/expo#47958, expo-task-manager 57.0.21),
 * which SDK 54 never received. Remove both once the app uses a version that includes it.
 */
const ROOT = join(__dirname, '..', '..');
const TASK_SERVICE = join(
  ROOT,
  'node_modules/expo-task-manager/android/src/main/java/expo/modules/taskManager/TaskService.java',
);

function methodBody(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect(start).toBeGreaterThan(-1);
  return source.slice(start, source.indexOf('\n  }\n', start));
}

describe('expo-task-manager patch', () => {
  const source = readFileSync(TASK_SERVICE, 'utf8');

  it('keeps the JS receiver when the headless record is invalidated', () => {
    const body = methodBody(source, 'private void invalidateAppRecord(');
    expect(body).toContain('invalidateApp(appScopeKey)');
    expect(body).not.toContain('sHeadlessTaskManagers.remove');
  });

  it('drops the JS receiver when its context is destroyed', () => {
    const body = methodBody(source, 'public void setTaskManager(');
    expect(body).toContain('sHeadlessTaskManagers.remove(appScopeKey);');
  });

  it('compiles the library from source, or Android would use the prebuilt one without the patch', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      expo?: { autolinking?: { android?: { buildFromSource?: string[] } } };
      scripts: Record<string, string>;
    };
    expect(manifest.expo?.autolinking?.android?.buildFromSource).toEqual([
      'expo-task-manager',
      'unimodules-app-loader',
    ]);
    expect(manifest.scripts.postinstall).toBe('patch-package');
  });
});
