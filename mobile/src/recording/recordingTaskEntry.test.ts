// Loads only the app entry file, with the router entry mocked: no screen is mounted, as when
// Android relaunches the JS runtime in the background. The tracker's task must exist here.
import '../../index';

import { RECORDING_TASK } from './recordingTask';

type TaskRegistry = { definedRecordingTasks?: string[]; openedRecordingDatabases?: number };

// Recorded in a global because jest's `clearMocks` resets mock calls before each test, and the
// tasks are defined when the entry file is imported, before the test runs.
jest.mock('expo-task-manager', () => ({
  defineTask: (name: string) => {
    const registry = globalThis as TaskRegistry;
    registry.definedRecordingTasks = [...(registry.definedRecordingTasks ?? []), name];
  },
}));
jest.mock('expo-router/entry', () => ({}));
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

  it('does not open the database until the task wakes up', () => {
    expect((globalThis as TaskRegistry).openedRecordingDatabases).toBeUndefined();
  });
});
