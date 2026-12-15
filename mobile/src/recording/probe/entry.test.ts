// Loads only the app entry file, with the router entry mocked: no screen is mounted, as when
// Android relaunches the JS runtime in the background. If the task were defined inside a route,
// it would not exist here.
import '../../../index';

type TaskRegistry = { definedTaskNames?: string[] };

// Records the names in a global because jest's `clearMocks` resets mock calls before each test,
// and the task is defined when the entry file is imported, before the test runs.
jest.mock('expo-task-manager', () => ({
  defineTask: (name: string) => {
    const registry = globalThis as TaskRegistry;
    registry.definedTaskNames = [...(registry.definedTaskNames ?? []), name];
  },
}));
jest.mock('expo-router/entry', () => ({}));

describe('app entry point (mobile/index.ts)', () => {
  it('defines the background GPS task without mounting any screen', () => {
    expect((globalThis as TaskRegistry).definedTaskNames).toContain('terrun-gps-probe');
  });
});
