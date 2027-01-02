import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import { RecordingStoreError, type RecordingStore } from '@/storage/recordingStore';

import { processLocationBatch } from './locationBatch';
import {
  finishRun,
  pauseRun,
  recoverRun,
  restartForegroundService,
  resumeRun,
  startRun,
  type RecordingActionDependencies,
} from './recordingActions';
import {
  at,
  autoPause,
  createFakeLocationService,
  fixAt,
  runnerId,
  type FakeLocationService,
} from './testing/recordingFixtures';
import { RECOVERY_MAX_GAP_S } from './recoveryFallback';
import { createRuntimeOrigin, type RuntimeOrigin } from './runtimeOrigin';

const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';

type Setup = {
  store: RecordingStore;
  location: FakeLocationService;
  deps: RecordingActionDependencies;
  clock: { now: number };
  app: { active: boolean };
};

/** The JS runtime starts at `at(0)`, like the run; the app is in the foreground. */
function setup(running = false): Setup {
  const store = createMemoryRecordingStore();
  const location = createFakeLocationService(running);
  const clock = { now: at(0) };
  const app = { active: true };
  return {
    store,
    location,
    clock,
    app,
    deps: dependenciesFor(store, location, clock, app, createRuntimeOrigin(at(0))),
  };
}

function dependenciesFor(
  store: RecordingStore,
  location: FakeLocationService,
  clock: { now: number },
  app: { active: boolean },
  runtime: RuntimeOrigin,
): RecordingActionDependencies {
  return {
    store,
    location,
    newClientId: () => id,
    now: () => clock.now,
    isAppActive: () => app.active,
    runtime,
    recoveryMaxGapS: RECOVERY_MAX_GAP_S,
  };
}

describe('P-08 actions on the stored run (CTZ-33)', () => {
  it('starts a run owned by the signed-in runner, then the location updates', async () => {
    const { store, location, deps } = setup();

    await expect(startRun(deps, runnerId, autoPause)).resolves.toEqual({
      kind: 'started',
      clientId: id,
    });

    expect(store.findUnfinished(runnerId)).toMatchObject({ clientId: id, userId: runnerId });
    expect(store.get(id)!.session.state).toBe('recording');
    expect(store.get(id)!.autoPause).toEqual(autoPause);
    expect(location.starts).toBe(1);
  });

  it('does not start without a signed-in runner', async () => {
    const { store, location, deps } = setup();

    await expect(startRun(deps, null, autoPause)).resolves.toEqual({ kind: 'no_user' });

    expect(store.findUnfinished(null)).toBeNull();
    expect(location.starts).toBe(0);
  });

  it('does not start a second run while one is unfinished', async () => {
    const { deps } = setup();
    await startRun(deps, runnerId, autoPause);

    await expect(startRun(deps, runnerId, autoPause)).resolves.toEqual({
      kind: 'already_unfinished',
      clientId: id,
    });
  });

  it('removes the empty run when the location updates cannot start', async () => {
    const { store, location, deps } = setup();
    location.failNextStart = true;

    const result = await startRun(deps, runnerId, autoPause);

    expect(result.kind).toBe('location_failed');
    expect(store.get(id)).toBeNull();
  });

  it('pauses and resumes in a new segment, keeping the location updates on', async () => {
    const { store, location, deps, clock } = setup();
    await startRun(deps, runnerId, autoPause);

    clock.now = at(5);
    expect(pauseRun(deps, id).kind).toBe('saved');
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'manual' });
    expect(location.running).toBe(true);

    clock.now = at(9);
    await expect(resumeRun(deps, id)).resolves.toMatchObject({ kind: 'saved' });
    expect(store.get(id)!.session).toMatchObject({ state: 'recording', segment: 1 });
    // Started again although running: that brings back a missing foreground service.
    expect(location.starts).toBe(2);
    expect(location.stops).toBe(0);
  });

  it('during a manual pause the GPS stays on, but its fixes store no point and add no distance', async () => {
    const { store, location, deps, clock } = setup();
    await startRun(deps, runnerId, autoPause);
    processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));
    const before = store.get(id)!.session;

    clock.now = at(8);
    pauseRun(deps, id);
    const result = processLocationBatch(store, id, [fixAt(10, 3), fixAt(14, 6), fixAt(18, 9)], () =>
      at(18),
    );

    expect(location.running).toBe(true);
    expect(result).toMatchObject({ kind: 'processed', stored: 0 });
    expect(store.listPoints(id)).toHaveLength(2);
    expect(store.get(id)!.session).toMatchObject({
      state: 'paused',
      pauseReason: 'manual',
      distanceM: before.distanceM,
    });
  });

  it('retries once when the location task wrote in between (stale)', async () => {
    const { store, deps, clock } = setup();
    await startRun(deps, runnerId, autoPause);
    const realSave = store.saveSession.bind(store);
    let calls = 0;
    store.saveSession = (clientId, session, expectedVersion, now) => {
      calls += 1;
      if (calls === 1) {
        processLocationBatch(store, id, [fixAt(2, 0)], () => at(2));
        throw new RecordingStoreError('another writer', 'stale');
      }
      return realSave(clientId, session, expectedVersion, now);
    };

    clock.now = at(4);
    expect(pauseRun(deps, id).kind).toBe('saved');

    expect(calls).toBe(2);
    expect(store.listPoints(id)).toHaveLength(1);
    expect(store.get(id)!.session.state).toBe('paused');
  });

  it('stores the automatic pause the screen showed when resuming from it', async () => {
    const { store, deps, clock } = setup(true);
    await startRun(deps, runnerId, autoPause);
    processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));

    clock.now = at(60);
    await resumeRun(deps, id);

    const session = store.get(id)!.session;
    expect(session).toMatchObject({ state: 'recording', segment: 1 });
    expect(session.closedMovingMs).toBe(6000);
  });

  it('finishes: stops the location updates and keeps the run for the upload', async () => {
    const { store, location, deps, clock } = setup();
    await startRun(deps, runnerId, autoPause);

    clock.now = at(30);
    await expect(finishRun(deps, id)).resolves.toMatchObject({ kind: 'saved' });

    expect(location.running).toBe(false);
    expect(store.get(id)!.session.state).toBe('finished');
    expect(store.findUnfinished(runnerId)).toBeNull();
  });

  describe('foreground service after Android restored the task', () => {
    it('opening P-08 starts the updates again while the task runs, only in the foreground', async () => {
      const { location, deps, app } = setup();
      await startRun(deps, runnerId, autoPause);

      app.active = false;
      await recoverRun(deps, runnerId);
      expect(location.starts).toBe(1);

      app.active = true;
      await expect(recoverRun(deps, runnerId)).resolves.toEqual({
        kind: 'task_running',
        clientId: id,
      });
      expect(location.starts).toBe(2);
    });

    it('does not start the updates on opening when the task is not running', async () => {
      const { location, deps } = setup();
      await startRun(deps, runnerId, autoPause);
      location.running = false;

      await expect(recoverRun(deps, runnerId)).resolves.toMatchObject({ kind: 'recovered' });
      expect(location.starts).toBe(1);
    });

    it('a failed restart while the task runs changes nothing: the run resumes', async () => {
      const { store, location, deps, clock } = setup();
      await startRun(deps, runnerId, autoPause);
      clock.now = at(5);
      pauseRun(deps, id);

      location.failNextStart = true;
      await expect(recoverRun(deps, runnerId)).resolves.toMatchObject({ kind: 'task_running' });
      location.failNextStart = true;
      clock.now = at(9);
      await expect(resumeRun(deps, id)).resolves.toMatchObject({ kind: 'saved' });
      expect(store.get(id)!.session.state).toBe('recording');
    });

    it('in the background, resuming a running task does not start it again', async () => {
      const { location, deps, clock, app } = setup();
      await startRun(deps, runnerId, autoPause);
      clock.now = at(5);
      pauseRun(deps, id);

      app.active = false;
      clock.now = at(9);
      await expect(resumeRun(deps, id)).resolves.toMatchObject({ kind: 'saved' });
      expect(location.starts).toBe(1);
    });
  });

  it('the first active does not bring the service back for an interrupted run', async () => {
    const { location, deps } = setup();
    await startRun(deps, runnerId, autoPause);
    location.running = false;
    await recoverRun(deps, runnerId);
    location.running = true;

    await restartForegroundService(deps, runnerId);

    expect(location.starts).toBe(1);
  });

  describe('recovery on opening P-08', () => {
    it('marks the run as interrupted only when the location task is not running', async () => {
      const { store, location, deps } = setup();
      await startRun(deps, runnerId, autoPause);
      processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));
      location.running = false;

      await expect(recoverRun(deps, runnerId)).resolves.toEqual({
        kind: 'recovered',
        clientId: id,
      });

      expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
      await expect(recoverRun(deps, runnerId)).resolves.toEqual({
        kind: 'already_recovered',
        clientId: id,
      });
    });

    it('leaves the run alone while the task keeps recording in the background', async () => {
      const { store, deps } = setup();
      await startRun(deps, runnerId, autoPause);

      await expect(recoverRun(deps, runnerId)).resolves.toEqual({
        kind: 'task_running',
        clientId: id,
      });
      expect(store.get(id)!.session.state).toBe('recording');
    });

    it("only looks at the signed-in runner's runs", async () => {
      const { deps } = setup();
      await startRun(deps, runnerId, autoPause);

      await expect(recoverRun(deps, 'another-runner')).resolves.toEqual({ kind: 'none' });
    });

    it('never stops the updates of an interrupted run, and Resume keeps storing points', async () => {
      const { store, location, deps, clock } = setup();
      await startRun(deps, runnerId, autoPause);
      processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));
      // A forced stop: a new runtime, with the location task restored by Android.
      const reopened = { ...deps, runtime: createRuntimeOrigin(at(100)) };
      clock.now = at(101);

      await expect(recoverRun(reopened, runnerId)).resolves.toMatchObject({ kind: 'recovered' });
      await expect(recoverRun(reopened, runnerId)).resolves.toMatchObject({
        kind: 'already_recovered',
      });
      expect(location).toMatchObject({ stops: 0, running: true, starts: 1 });

      clock.now = at(110);
      await resumeRun(reopened, id);
      processLocationBatch(store, id, [fixAt(112, 2), fixAt(140, 9)], () => at(140));

      expect(location).toMatchObject({ stops: 0, starts: 2 });
      expect(store.get(id)!.session).toMatchObject({ segment: 1, nextSeq: 4 });
    });

    it('resumes a recovered run by starting the location updates again', async () => {
      const { store, location, deps, clock } = setup();
      await startRun(deps, runnerId, autoPause);
      location.running = false;
      await recoverRun(deps, runnerId);

      clock.now = at(120);
      await expect(resumeRun(deps, id)).resolves.toMatchObject({ kind: 'saved' });

      expect(location.starts).toBe(2);
      expect(store.get(id)!.session.state).toBe('recording');
    });
  });
});
