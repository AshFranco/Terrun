import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';

import { processLocationBatch } from './locationBatch';
import {
  finishRun,
  pauseRun,
  recoverRun,
  resumeRun,
  startRun,
  type RecordingActionDependencies,
} from './recordingActions';
import { liveMetrics } from './recordingSession';
import { createRuntimeOrigin, type RuntimeOrigin } from './runtimeOrigin';
import {
  at,
  autoPause,
  createFakeLocationService,
  fixAt,
  runnerId,
  type FakeLocationService,
} from './testing/recordingFixtures';

const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';

type Runtime = {
  origin: RuntimeOrigin;
  deps: RecordingActionDependencies;
  location: FakeLocationService;
  clock: { now: number };
  /** The location task's batch, in this runtime, written at the last fix's time. */
  batch: (...fixes: ReturnType<typeof fixAt>[]) => ReturnType<typeof processLocationBatch>;
};

/** A JS runtime that started at `startedAt`: P-08 and the location task share it. */
function runtimeAt(store: RecordingStore, startedAt: number, taskRunning = true): Runtime {
  const origin = createRuntimeOrigin(startedAt);
  const location = createFakeLocationService(taskRunning);
  const clock = { now: startedAt };
  const deps: RecordingActionDependencies = {
    store,
    location,
    newClientId: () => id,
    now: () => clock.now,
    isAppActive: () => true,
    runtime: origin,
  };
  const batch: Runtime['batch'] = (...fixes) =>
    processLocationBatch(store, id, fixes, () => fixes[fixes.length - 1]!.recordedAt, origin);
  return { origin, deps, location, clock, batch };
}

/** A run recording since `at(0)` with points at 2 s and 6 s, written by the runtime that died. */
async function runLeftByDeadRuntime(): Promise<RecordingStore> {
  const store = createMemoryRecordingStore();
  const dead = runtimeAt(store, at(0));
  await startRun(dead.deps, runnerId, autoPause);
  dead.batch(fixAt(2, 0), fixAt(6, 1));
  return store;
}

/** The same run, then auto-paused: the runner stood still from 6 s, slow fixes until 30 s. */
async function runAutoPausedByDeadRuntime(): Promise<RecordingStore> {
  const store = await runLeftByDeadRuntime();
  const dead = runtimeAt(store, at(0));
  dead.origin.written.add(id);
  dead.batch(fixAt(12, 1, 0), fixAt(30, 1, 0));
  expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
  return store;
}

describe('runs left by a dead JS runtime (CTZ-33, #247)', () => {
  it('new process after a forced stop: the task was restored, but the run is interrupted', async () => {
    const store = await runLeftByDeadRuntime();
    // Android restored the task in the new process, so it reports running.
    const reopened = runtimeAt(store, at(300), true);

    await expect(recoverRun(reopened.deps, runnerId)).resolves.toEqual({
      kind: 'recovered',
      clientId: id,
    });

    const { session } = store.get(id)!;
    // Closed at the last point: the 294 s the app was dead are not moving time.
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'interrupted', pausedAt: at(6) });
    expect(liveMetrics(session, at(300)).movingTimeS).toBe(6);
    // And the foreground service is started again, the app being in the foreground.
    expect(reopened.location.starts).toBe(1);
  });

  it('process alive: a long Doze gap is no false alarm', async () => {
    const store = createMemoryRecordingStore();
    const alive = runtimeAt(store, at(0));
    await startRun(alive.deps, runnerId, autoPause);
    alive.batch(fixAt(2, 0), fixAt(6, 1));

    // 144 s without a batch (measured with Doze), then the screen opens and a batch arrives.
    alive.clock.now = at(150);
    await expect(recoverRun(alive.deps, runnerId)).resolves.toMatchObject({ kind: 'task_running' });
    expect(alive.batch(fixAt(150, 40))).toMatchObject({ kind: 'processed', stored: 1 });
    expect(store.get(id)!.session.state).toBe('recording');
  });

  it('a run created in this process is no false alarm, before or after its first point', async () => {
    const store = createMemoryRecordingStore();
    const current = runtimeAt(store, at(100));
    current.clock.now = at(100);
    await startRun(current.deps, runnerId, autoPause);

    await expect(recoverRun(current.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(current.batch(fixAt(102, 0), fixAt(106, 1))).toMatchObject({
      kind: 'processed',
      stored: 2,
    });
  });

  it('nor when the clock goes back after the runtime started', async () => {
    const store = createMemoryRecordingStore();
    const current = runtimeAt(store, at(100));
    // The clock was corrected 10 s back: the run is written "before" this runtime started.
    current.clock.now = at(90);
    await startRun(current.deps, runnerId, autoPause);

    expect(store.get(id)!.updatedAt).toBeLessThan(at(100));
    await expect(recoverRun(current.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(current.batch(fixAt(92, 0))).toMatchObject({ kind: 'processed', stored: 1 });
  });

  it("the task's first batch arrives before P-08: it interrupts the run and stores nothing", async () => {
    const store = await runLeftByDeadRuntime();
    const reopened = runtimeAt(store, at(300));

    expect(reopened.batch(fixAt(301, 80), fixAt(303, 81))).toEqual({
      kind: 'interrupted',
      version: 3,
      stored: 0,
      discarded: 0,
    });
    // Later fixes are ignored until the runner chooses.
    expect(reopened.batch(fixAt(305, 82))).toMatchObject({ kind: 'processed', stored: 0 });
    expect(store.listPoints(id)).toHaveLength(2);

    // P-08 opens afterwards and shows the recovered run.
    reopened.clock.now = at(310);
    await expect(recoverRun(reopened.deps, runnerId)).resolves.toEqual({
      kind: 'already_recovered',
      clientId: id,
    });

    // Resuming opens a new segment: no distance across the gap.
    const before = store.get(id)!.session.distanceM;
    await resumeRun(reopened.deps, id);
    expect(reopened.batch(fixAt(312, 90), fixAt(316, 91))).toMatchObject({ stored: 2 });
    const after = store.get(id)!;
    expect(after.session.segment).toBe(1);
    expect(after.session.distanceM - before).toBeLessThan(20);
  });

  it('the screen interrupting in the middle of a batch leaves it to the screen', async () => {
    const store = await runLeftByDeadRuntime();
    const reopened = runtimeAt(store, at(300));
    let rivalDone = false;
    const rival: RecordingStore = {
      ...store,
      saveSession(...args) {
        if (!rivalDone) {
          rivalDone = true;
          // P-08's first write, in this runtime, lands between the batch's read and its write.
          pauseRun(reopened.deps, id);
        }
        return store.saveSession(...args);
      },
    };

    const result = processLocationBatch(
      rival,
      id,
      [fixAt(301, 80)],
      () => at(301),
      reopened.origin,
    );

    expect(result).toMatchObject({ kind: 'processed', stored: 0 });
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
  });

  it('finishing without opening the recovery first ends the run when the app died', async () => {
    const store = await runLeftByDeadRuntime();
    const reopened = runtimeAt(store, at(300));

    await finishRun(reopened.deps, id);

    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'finished', endedAt: at(6) });
    expect(liveMetrics(session, at(300)).movingTimeS).toBe(6);
  });

  it('a run a dead runtime left auto-paused is interrupted, not resumed by a fast fix', async () => {
    const store = await runAutoPausedByDeadRuntime();
    const paused = store.get(id)!.session;
    const points = store.listPoints(id).length;
    const reopened = runtimeAt(store, at(300));

    expect(reopened.batch(fixAt(301, 40), fixAt(303, 41))).toMatchObject({
      kind: 'interrupted',
      stored: 0,
    });
    const { session } = store.get(id)!;
    expect(session).toMatchObject({
      state: 'paused',
      pauseReason: 'interrupted',
      pausedAt: paused.pausedAt,
      segment: 0,
    });
    expect(store.listPoints(id)).toHaveLength(points);
    expect(reopened.batch(fixAt(305, 42))).toMatchObject({ kind: 'processed', stored: 0 });
    expect(store.get(id)!.session.pauseReason).toBe('interrupted');
  });

  it('P-08 opening first interrupts a run a dead runtime left auto-paused', async () => {
    const store = await runAutoPausedByDeadRuntime();
    const reopened = runtimeAt(store, at(300));

    await expect(recoverRun(reopened.deps, runnerId)).resolves.toEqual({
      kind: 'recovered',
      clientId: id,
    });
    expect(store.get(id)!.session.pauseReason).toBe('interrupted');
  });

  it('an auto-pause in this runtime still resumes on a fast fix', async () => {
    const store = await runAutoPausedByDeadRuntime();
    const reopened = runtimeAt(store, at(300));
    await resumeRun(reopened.deps, id);
    reopened.batch(fixAt(302, 50), fixAt(304, 50, 0), fixAt(330, 50, 0));
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'auto' });

    expect(reopened.batch(fixAt(340, 60))).toMatchObject({ kind: 'processed', stored: 1 });
    expect(store.get(id)!.session).toMatchObject({ state: 'recording', segment: 2 });
  });

  it('a run a dead runtime left manually paused stays manual, whoever writes first', async () => {
    const store = createMemoryRecordingStore();
    const dead = runtimeAt(store, at(0));
    await startRun(dead.deps, runnerId, autoPause);
    dead.clock.now = at(5);
    pauseRun(dead.deps, id);
    const reopened = runtimeAt(store, at(300));

    expect(reopened.batch(fixAt(301, 40), fixAt(303, 41))).toMatchObject({
      kind: 'processed',
      stored: 0,
    });
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'manual' });

    await expect(recoverRun(reopened.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(store.get(id)!.session.pauseReason).toBe('manual');
  });
});
