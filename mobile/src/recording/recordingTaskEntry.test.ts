// Loads only the app entry file, with the router entry mocked: no screen is mounted, as when
// Android relaunches the JS runtime in the background. The tracker's task must exist here.
import { readFileSync } from 'fs';
import { join } from 'path';

import '../../index';

import { AppState } from 'react-native';

import { recordingLocationService } from './recordingLocation';
import { RECORDING_TASK } from './recordingTask';
import { handleOutcome } from './recordingTaskEntry';
import { RECOVERY_COLD_START_MAX_S } from './recoveryFallback';
import { APP_RUNTIME } from './runtimeOrigin';

type TaskRegistry = {
  definedRecordingTasks?: string[];
  openedRecordingDatabases?: number;
  firstActiveWatch?: { appState: unknown; onFirstActive: () => void };
  firstActiveCalls?: Record<string, unknown>[];
};

// Recorded in a global because jest's `clearMocks` resets mock calls before each test, and the
// tasks are defined when the entry file is imported, before the test runs.
jest.mock('expo-task-manager', () => ({
  defineTask: (name: string) => {
    const registry = globalThis as TaskRegistry;
    registry.definedRecordingTasks = [...(registry.definedRecordingTasks ?? []), name];
  },
}));
jest.mock('expo-router/entry', () => ({}));
// Keeps what the entry passes, so a test can fire the first `active` itself: React Native's
// AppState mock never reaches `active`, and its listener calls are cleared before each test.
jest.mock('./coldStart', () => ({
  ...jest.requireActual('./coldStart'),
  watchFirstActive: (appState: unknown, onFirstActive: () => void) => {
    (globalThis as TaskRegistry).firstActiveWatch = { appState, onFirstActive };
  },
}));
jest.mock('./firstActive', () => ({
  handleFirstActive: (dependencies: Record<string, unknown>) => {
    const registry = globalThis as TaskRegistry;
    registry.firstActiveCalls = [...(registry.firstActiveCalls ?? []), dependencies];
    return Promise.resolve();
  },
}));
jest.mock('@/storage/expoSqliteDriver', () => ({
  openExpoSqliteDriver: () => {
    const registry = globalThis as TaskRegistry;
    registry.openedRecordingDatabases = (registry.openedRecordingDatabases ?? 0) + 1;
    throw new Error('the database must not open on import');
  },
}));

describe('app entry point registers the recording task (CTZ-33)', () => {
  it('defines the tracker task next to the GPS probe, without mounting any screen', () => {
    const { definedRecordingTasks } = globalThis as TaskRegistry;
    expect(definedRecordingTasks).toContain(RECORDING_TASK);
    expect(definedRecordingTasks).toContain('terrun-gps-probe');
  });

  it('notes when the runtime started before any task can write a run', () => {
    const entry = readFileSync(join(__dirname, '../../index.ts'), 'utf8');
    const origin = entry.indexOf("import './src/recording/runtimeOrigin';");
    expect(origin).toBeGreaterThan(-1);
    expect(origin).toBeLessThan(entry.indexOf("import './src/recording/probe/probeTask';"));
    expect(origin).toBeLessThan(entry.indexOf("import './src/recording/recordingTaskEntry';"));
  });

  it('does not open the database until the task wakes up', () => {
    expect((globalThis as TaskRegistry).openedRecordingDatabases).toBeUndefined();
  });

  it('stops the location updates when a batch interrupts the run, so the notification goes', () => {
    const stop = jest.spyOn(recordingLocationService, 'stop').mockResolvedValue(undefined);
    const batch = { stored: 0, discarded: 0, version: 3 };

    handleOutcome({ kind: 'batch', clientId: 'run-1', result: { kind: 'processed', ...batch } });
    expect(stop).not.toHaveBeenCalled();

    handleOutcome({ kind: 'batch', clientId: 'run-1', result: { kind: 'interrupted', ...batch } });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('hands the first active to handleFirstActive, once, with the real dependencies', () => {
    const registry = globalThis as TaskRegistry;
    expect(registry.firstActiveWatch?.appState).toBe(AppState);
    expect(registry.firstActiveCalls).toBeUndefined();

    registry.firstActiveWatch!.onFirstActive();

    expect(registry.firstActiveCalls).toHaveLength(1);
    expect(registry.firstActiveCalls![0]).toMatchObject({
      runtime: APP_RUNTIME,
      location: recordingLocationService,
      maxDelayS: RECOVERY_COLD_START_MAX_S,
    });
  });
});
