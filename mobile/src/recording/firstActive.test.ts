import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';

import { watchFirstActive } from './coldStart';
import { handleFirstActive, type FirstActiveDependencies } from './firstActive';
import {
  createRecordingSession,
  finishRecording,
  pauseRecording,
  startRecording,
  type RecordingSession,
} from './recordingSession';
import { RECOVERY_COLD_START_MAX_S, RECOVERY_MAX_GAP_S } from './recoveryFallback';
import { createRuntimeOrigin } from './runtimeOrigin';
import {
  at,
  autoPause,
  createFakeLocationService,
  runnerId,
  type FakeLocationService,
} from './testing/recordingFixtures';

const clientId = 'run-1';
const recording = (): RecordingSession => startRecording(createRecordingSession(), at(0));

type Setup = {
  dependencies: FirstActiveDependencies;
  location: FakeLocationService;
  store: RecordingStore;
  openStore: jest.Mock<RecordingStore, []>;
};

function setup({
  session = recording() as RecordingSession | null,
  taskRegistered = true,
  appActive = true,
  now = at(5),
} = {}): Setup {
  const store = createMemoryRecordingStore();
  if (session) {
    store.create(clientId, runnerId, session, autoPause, at(0));
  }
  const location = createFakeLocationService(taskRegistered);
  const openStore = jest.fn(() => store);
  const dependencies: FirstActiveDependencies = {
    runtime: createRuntimeOrigin(at(0)),
    openStore,
    location,
    isAppActive: () => appActive,
    now,
    maxDelayS: RECOVERY_COLD_START_MAX_S,
    maxGapS: RECOVERY_MAX_GAP_S,
  };
  return { dependencies, location, store, openStore };
}

type Listener = (state: string) => void;

function fakeAppState(currentState: string) {
  const listeners = new Set<Listener>();
  return {
    currentState,
    addEventListener: (_type: 'change', listener: Listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    change(state: string) {
      this.currentState = state;
      [...listeners].forEach((listener) => listener(state));
    },
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('foreground service on the first active (D-93 (d)(2), Diana, #247, 29/12)', () => {
  it('starts the location updates once, without mounting P-08', async () => {
    const { dependencies, location } = setup();
    await handleFirstActive(dependencies);
    expect(location.starts).toBe(1);
  });

  it('starts them on the first change to active, and not on the second one', async () => {
    const { dependencies, location } = setup();
    const appState = fakeAppState('background');
    watchFirstActive(appState, () => {
      void handleFirstActive(dependencies);
    });
    await flush();
    expect(location.starts).toBe(0);

    appState.change('active');
    await flush();
    expect(location.starts).toBe(1);

    appState.change('background');
    appState.change('active');
    await flush();
    expect(location.starts).toBe(1);
  });

  it('does nothing on a second call in the same runtime', async () => {
    const { dependencies, location } = setup();
    await handleFirstActive(dependencies);
    await handleFirstActive(dependencies);
    expect(location.starts).toBe(1);
  });

  it('does not start them without an unfinished run', async () => {
    const { dependencies, location } = setup({ session: null });
    await handleFirstActive(dependencies);
    expect(location.starts).toBe(0);
  });

  it('does not start them for a finished run', async () => {
    const { dependencies, location } = setup({ session: finishRecording(recording(), at(60)) });
    await handleFirstActive(dependencies);
    expect(location.starts).toBe(0);
  });

  it('does not start them without the task registered, nor open the store', async () => {
    const { dependencies, location, openStore } = setup({ taskRegistered: false });
    await handleFirstActive(dependencies);
    expect(location.starts).toBe(0);
    expect(openStore).not.toHaveBeenCalled();
  });

  it('does not start them if the app is no longer active', async () => {
    const { dependencies, location } = setup({ appActive: false });
    await handleFirstActive(dependencies);
    expect(location.starts).toBe(0);
  });

  it('interrupts a run left more than 60 s ago, and leaves the service off until Resume', async () => {
    const { dependencies, location, store } = setup({ now: at(61) });
    Object.assign(dependencies, { runtime: createRuntimeOrigin(at(60)) });

    await handleFirstActive(dependencies);

    expect(store.get(clientId)!.session).toMatchObject({
      state: 'paused',
      pauseReason: 'interrupted',
    });
    expect(location.starts).toBe(0);
  });

  it('starts them for a run paused by hand, however long ago', async () => {
    const { dependencies, location, store } = setup({
      session: pauseRecording(recording(), at(10)),
      now: at(601),
    });
    Object.assign(dependencies, { runtime: createRuntimeOrigin(at(600)) });

    await handleFirstActive(dependencies);

    expect(location.starts).toBe(1);
    expect(store.get(clientId)!.session.pauseReason).toBe('manual');
  });

  it('runs after resolveColdStart: a run it interrupted does not get the service', async () => {
    const { dependencies, location, store } = setup();
    dependencies.runtime.coldStartCandidates.add(clientId);

    await handleFirstActive(dependencies);

    expect(store.get(clientId)!.session.pauseReason).toBe('interrupted');
    expect(location.starts).toBe(0);
    expect(dependencies.runtime.firstActiveAt).toBe(at(5));
  });

  it('never rejects: a store that cannot open or a start that fails is left to P-08', async () => {
    const failingStore = setup();
    failingStore.dependencies.openStore = () => {
      throw new Error('database could not open');
    };
    await expect(handleFirstActive(failingStore.dependencies)).resolves.toBeUndefined();
    expect(failingStore.location.starts).toBe(0);

    const failingStart = setup();
    failingStart.location.failNextStart = true;
    await expect(handleFirstActive(failingStart.dependencies)).resolves.toBeUndefined();
  });
});
