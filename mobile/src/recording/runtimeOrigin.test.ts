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
import {
  createRecordingSession,
  haversineDistanceM,
  liveMetrics,
  pauseRecording,
  startRecording,
  type RecordingSession,
} from './recordingSession';
import { resolveColdStart, watchFirstActive } from './coldStart';
import { RECOVERY_COLD_START_MAX_S, RECOVERY_MAX_GAP_S } from './recoveryFallback';
import { createRuntimeOrigin, decideFirstWrite, type RuntimeOrigin } from './runtimeOrigin';
import {
  at,
  autoPause,
  createFakeLocationService,
  fixAt,
  runnerId,
  type FakeLocationService,
} from './testing/recordingFixtures';

const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';
/** The gap that stays in the same segment (D-93): the app's constant. */
const maxGapS = RECOVERY_MAX_GAP_S;

type Runtime = {
  origin: RuntimeOrigin;
  /** Whether the app is on screen; it is unless a test moves it away. */
  app: { active: boolean };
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
  const app = { active: true };
  const deps: RecordingActionDependencies = {
    store,
    location,
    newClientId: () => id,
    now: () => clock.now,
    isAppActive: () => app.active,
    runtime: origin,
    recoveryMaxGapS: maxGapS,
  };
  const batch: Runtime['batch'] = (...fixes) =>
    processLocationBatch(store, id, fixes, () => fixes[fixes.length - 1]!.recordedAt, {
      runtime: origin,
      isAppActive: () => app.active,
      maxGapS,
    });
  return { origin, app, deps, location, clock, batch };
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
    // The service waits for Resume (Diana, #313), but the updates stay registered: stopping them
    // lost what the A21s recorded after resuming (#313, 1/1).
    expect(reopened.location).toMatchObject({ starts: 0, stops: 0, running: true });
    await expect(recoverRun(reopened.deps, runnerId)).resolves.toMatchObject({
      kind: 'already_recovered',
    });
    expect(reopened.location.starts).toBe(0);

    await resumeRun(reopened.deps, id);
    expect(reopened.location).toMatchObject({ starts: 1, running: true });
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

    const result = processLocationBatch(rival, id, [fixAt(301, 80)], () => at(301), {
      runtime: reopened.origin,
      isAppActive: () => true,
      maxGapS,
    });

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

describe('what the first write of a runtime decides (CTZ-33, D-93)', () => {
  /** Recording since `at(0)`, no point yet: the gap counts from the start of the span. */
  const recording = startRecording(createRecordingSession(), at(0));
  /** Auto-paused at `at(5)` without points: the gap counts from the start of the pause. */
  const autoPaused = { ...pauseRecording(recording, at(5)), pauseReason: 'auto' as const };
  const runAt = (session: RecordingSession, updatedAt: number) => ({
    clientId: id,
    session,
    updatedAt,
  });
  /** A dead runtime wrote the run at `at(5)`; the new point arrives at `at(newPointS)`. */
  function decide(session: RecordingSession, newPointS: number, isAppActive: boolean) {
    return decideFirstWrite(createRuntimeOrigin(at(6)), runAt(session, at(5)), {
      newPointAt: at(newPointS),
      isAppActive,
      maxGapS,
    });
  }

  it('a run this runtime wrote, or written after it started, is its own', () => {
    const origin = createRuntimeOrigin(at(100));
    origin.written.add(id);
    const context = { newPointAt: at(500), isAppActive: true, maxGapS };
    expect(decideFirstWrite(origin, runAt(recording, at(1)), context)).toBe('own');
    expect(decideFirstWrite(createRuntimeOrigin(at(100)), runAt(recording, at(100)), context)).toBe(
      'own',
    );
  });

  it('a manual pause is always its own', () => {
    expect(decide(pauseRecording(recording, at(5)), 300, true)).toBe('own');
  });

  it('a gap up to the threshold (<=) goes on, on screen or not', () => {
    expect(decide(recording, maxGapS, true)).toBe('continue');
    expect(decide(recording, maxGapS, false)).toBe('continue');
  });

  it('a longer gap: interrupt on screen, new segment away from it', () => {
    expect(decide(recording, maxGapS + 0.001, true)).toBe('interrupt');
    expect(decide(recording, maxGapS + 0.001, false)).toBe('new_segment');
  });

  it('an auto-pause away from the screen stays as it is; on screen it is interrupted', () => {
    expect(decide(autoPaused, 5 + maxGapS + 1, false)).toBe('continue');
    expect(decide(autoPaused, 5 + maxGapS + 1, true)).toBe('interrupt');
    expect(decide(autoPaused, 5 + maxGapS, true)).toBe('continue');
  });
});

describe('Android brings the process back with the runner away from the screen (D-93)', () => {
  it('back within the threshold: the run goes on in the same segment', async () => {
    const store = await runLeftByDeadRuntime();
    const revived = runtimeAt(store, at(8));
    revived.app.active = false;

    expect(revived.batch(fixAt(9, 2))).toMatchObject({ kind: 'processed', stored: 1 });
    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'recording', segment: 0 });
    expect(session.gaps).toBeUndefined();
  });

  it('a runtime recreated 4 times in 13 s keeps one segment and raises no alarm', async () => {
    const store = await runLeftByDeadRuntime();
    for (const startS of [7, 10, 13, 16]) {
      const runtime = runtimeAt(store, at(startS));
      runtime.app.active = false;
      expect(runtime.batch(fixAt(startS + 1, startS))).toMatchObject({ stored: 1 });
    }

    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'recording', segment: 0 });
    expect(session.gaps).toBeUndefined();
    expect(store.listPoints(id)).toHaveLength(6);
  });

  it('back after a long gap: a new segment from the first fix, the gap marked, nothing paused', async () => {
    const store = await runLeftByDeadRuntime();
    const before = store.get(id)!.session.distanceM;
    const revived = runtimeAt(store, at(300));
    revived.app.active = false;

    expect(revived.batch(fixAt(301, 80), fixAt(303, 81))).toMatchObject({
      kind: 'processed',
      stored: 2,
    });
    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'recording', pauseReason: null, segment: 1 });
    expect(session.gaps).toEqual([
      { afterSeq: 1, fromAt: at(6), toAt: at(301), reason: 'process_restart' },
    ]);
    // No straight line across the gap, and the gap is not moving time: 6 s + 2 s.
    expect(session.distanceM - before).toBeCloseTo(
      haversineDistanceM(fixAt(301, 80), fixAt(303, 81)),
    );
    expect(liveMetrics(session, at(303)).movingTimeS).toBe(8);
    expect(store.listPoints(id).map((point) => point.segment)).toEqual([0, 0, 1, 1]);

    // The next batch is this runtime's own: nothing more is cut.
    expect(revived.batch(fixAt(305, 82))).toMatchObject({ stored: 1 });
    expect(store.get(id)!.session.gaps).toHaveLength(1);
  });

  it('an auto-pause left by a dead runtime resumes on its own on a fast fix, not interrupted', async () => {
    const store = await runAutoPausedByDeadRuntime();
    const revived = runtimeAt(store, at(300));
    revived.app.active = false;

    expect(revived.batch(fixAt(301, 40))).toMatchObject({ kind: 'processed', stored: 1 });
    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'recording', pauseReason: null, segment: 1 });
    expect(session.gaps).toBeUndefined();
  });

  it('P-08 opened soon after a restart: no false alarm, the run goes on', async () => {
    const store = await runLeftByDeadRuntime();
    const opened = runtimeAt(store, at(10));
    opened.clock.now = at(12);

    await expect(recoverRun(opened.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(store.get(id)!.session.state).toBe('recording');
  });

  it('P-08 before the app is active, after a long gap: the task cuts the segment later', async () => {
    const store = await runLeftByDeadRuntime();
    const revived = runtimeAt(store, at(300));
    revived.app.active = false;

    await expect(recoverRun(revived.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(store.get(id)!.session.state).toBe('recording');
    expect(revived.batch(fixAt(301, 80))).toMatchObject({ stored: 1 });
    expect(store.get(id)!.session.segment).toBe(1);
  });

  it('finishing soon after a restart ends the run now, not when the runtime died', async () => {
    const store = await runLeftByDeadRuntime();
    const opened = runtimeAt(store, at(10));
    opened.clock.now = at(12);

    await finishRun(opened.deps, id);
    expect(store.get(id)!.session).toMatchObject({ state: 'finished', endedAt: at(12) });
  });
});

describe('D-93 rules for a run a dead runtime left (Ashley, #247, 29/12)', () => {
  /** The threshold the rules fix: up to 60 s goes on, longer cuts or interrupts. */
  const ruleGapS = 60;

  it('the threshold is the named 60 s constant', () => {
    expect(RECOVERY_MAX_GAP_S).toBe(ruleGapS);
  });

  it('reopened on screen exactly 60 s after the last point: the run goes on (<=)', async () => {
    const store = await runLeftByDeadRuntime();
    const opened = runtimeAt(store, at(10));
    opened.clock.now = at(6 + ruleGapS);

    await expect(recoverRun(opened.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(store.get(id)!.session.state).toBe('recording');

    const later = runtimeAt(await runLeftByDeadRuntime(), at(10));
    later.clock.now = at(6 + ruleGapS + 1);
    await expect(recoverRun(later.deps, runnerId)).resolves.toMatchObject({ kind: 'recovered' });
  });

  it('the gap counts from the last point, not the last write: an auto-pause saved later', async () => {
    // The last point is at 30 s. A slow fix at 50 s, during the auto-pause, is written without a
    // point. Reopened on screen at 91 s: 61 s since the last point, so interrupted, although the
    // last write is only 41 s old.
    const store = await runAutoPausedByDeadRuntime();
    const dead = runtimeAt(store, at(0));
    dead.origin.written.add(id);
    expect(dead.batch(fixAt(50, 1, 0))).toMatchObject({ kind: 'processed', stored: 0 });
    expect(store.get(id)!.session.lastPoint?.recordedAt).toBe(at(30));
    expect(store.get(id)!.updatedAt).toBe(at(50));
    const opened = runtimeAt(store, at(60));
    opened.clock.now = at(30 + maxGapS + 1);

    await expect(recoverRun(opened.deps, runnerId)).resolves.toMatchObject({ kind: 'recovered' });
    expect(store.get(id)!.session.pauseReason).toBe('interrupted');
  });

  it("the gap ends at the new point's time, not when the batch is processed", async () => {
    // Away from the screen the OS delivers a fix taken at 30 s only at 100 s: 24 s after the last
    // point, so the same segment, although the last write is 94 s old.
    const store = await runLeftByDeadRuntime();
    const origin = createRuntimeOrigin(at(20));
    const result = processLocationBatch(store, id, [fixAt(30, 4)], () => at(100), {
      runtime: origin,
      isAppActive: () => false,
      maxGapS,
    });

    expect(result).toMatchObject({ kind: 'processed', stored: 1 });
    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'recording', segment: 0 });
    expect(session.gaps).toBeUndefined();
  });

  it('a segment without points yet: the gap counts from the start of the span', async () => {
    // The dead runtime resumed at 10 s and stored no point after it.
    const store = await runLeftByDeadRuntime();
    const dead = runtimeAt(store, at(0));
    dead.origin.written.add(id);
    dead.clock.now = at(8);
    pauseRun(dead.deps, id);
    dead.clock.now = at(10);
    await resumeRun(dead.deps, id);
    expect(store.get(id)!.session).toMatchObject({ segment: 1, spanStartedAt: at(10) });

    const within = runtimeAt(store, at(20));
    within.app.active = false;
    expect(within.batch(fixAt(10 + ruleGapS, 5))).toMatchObject({ stored: 1 });
    expect(store.get(id)!.session).toMatchObject({ segment: 1 });
    expect(store.get(id)!.session.gaps).toBeUndefined();
  });

  it('a segment without points, back after more than 60 s: a new segment, the gap marked', async () => {
    const store = await runLeftByDeadRuntime();
    const dead = runtimeAt(store, at(0));
    dead.origin.written.add(id);
    dead.clock.now = at(8);
    pauseRun(dead.deps, id);
    dead.clock.now = at(10);
    await resumeRun(dead.deps, id);

    const revived = runtimeAt(store, at(20));
    revived.app.active = false;
    expect(revived.batch(fixAt(10 + ruleGapS + 1, 5))).toMatchObject({ stored: 1 });
    expect(store.get(id)!.session.gaps).toEqual([
      { afterSeq: null, fromAt: at(10), toAt: at(10 + ruleGapS + 1), reason: 'process_restart' },
    ]);
  });
});

describe('cold start: the first active decides (Ashley, #247, 30/12)', () => {
  const ruleDelayS = 10;

  /**
   * A run a dead runtime left recording: a new runtime starts at 300 s, away from the screen, and
   * the task's first batch arrives first, more than 60 s after the last point (6 s).
   */
  async function coldStartAfterLongGap(): Promise<{ store: RecordingStore; revived: Runtime }> {
    const store = await runLeftByDeadRuntime();
    const revived = runtimeAt(store, at(300));
    revived.app.active = false;
    expect(revived.batch(fixAt(300, 5))).toMatchObject({ kind: 'processed', stored: 1 });
    expect(store.get(id)!.session.state).toBe('recording');
    return { store, revived };
  }

  /** The app reaches 'active' for the first time in `revived`, at `seconds`. */
  function firstActive(store: RecordingStore, revived: Runtime, seconds: number): string[] {
    revived.app.active = true;
    revived.clock.now = at(seconds);
    return resolveColdStart({
      runtime: revived.origin,
      openStore: () => store,
      now: at(seconds),
      maxDelayS: RECOVERY_COLD_START_MAX_S,
      maxGapS,
    });
  }

  it('the threshold is the named 10 s constant', () => {
    expect(RECOVERY_COLD_START_MAX_S).toBe(ruleDelayS);
  });

  it('active exactly 10 s after the runtime started: the runner opened it, interrupted', async () => {
    const { store, revived } = await coldStartAfterLongGap();

    expect(firstActive(store, revived, 300 + ruleDelayS)).toEqual([id]);

    const { session } = store.get(id)!;
    // Closed at its last point; the new segment's point and the marked gap are kept.
    expect(session).toMatchObject({
      state: 'paused',
      pauseReason: 'interrupted',
      pausedAt: at(300),
    });
    expect(session.gaps).toEqual([
      { afterSeq: 1, fromAt: at(6), toAt: at(300), reason: 'process_restart' },
    ]);
    expect(store.listPoints(id)).toHaveLength(3);
    // Later fixes are ignored until the runner chooses, as in the other interruptions.
    expect(revived.batch(fixAt(312, 6))).toMatchObject({ kind: 'processed', stored: 0 });
    expect(store.listPoints(id)).toHaveLength(3);
    // P-08 then shows the notice: the run is already recovered.
    await expect(recoverRun(revived.deps, runnerId)).resolves.toEqual({
      kind: 'already_recovered',
      clientId: id,
    });
  });

  it('active more than 10 s after: Android relaunched it, the run goes on without notice', async () => {
    const { store, revived } = await coldStartAfterLongGap();

    expect(firstActive(store, revived, 300 + ruleDelayS + 1)).toEqual([]);

    expect(store.get(id)!.session).toMatchObject({ state: 'recording', pauseReason: null });
    expect(revived.batch(fixAt(312, 6))).toMatchObject({ kind: 'processed', stored: 1 });
  });

  describe('the process came back soon and then went silent (A21s, #247, 30/12)', () => {
    /** Android brings the process back 1 s after the last point (6 s) and stores one more. */
    async function relaunchedSoon(): Promise<{ store: RecordingStore; revived: Runtime }> {
      const store = await runLeftByDeadRuntime();
      const revived = runtimeAt(store, at(7));
      revived.app.active = false;
      expect(revived.batch(fixAt(10, 4))).toMatchObject({ kind: 'processed', stored: 1 });
      return { store, revived };
    }

    it('interrupts the run after more than 60 s without points, and the silence adds nothing', async () => {
      const { store, revived } = await relaunchedSoon();

      expect(firstActive(store, revived, 10 + maxGapS + 1)).toEqual([id]);

      const { session } = store.get(id)!;
      expect(session).toMatchObject({
        state: 'paused',
        pauseReason: 'interrupted',
        pausedAt: at(10),
      });
      expect(liveMetrics(session, at(500)).movingTimeS).toBe(10);
      expect(store.listPoints(id)).toHaveLength(3);
      await expect(recoverRun(revived.deps, runnerId)).resolves.toMatchObject({
        kind: 'already_recovered',
      });
    });

    it('goes on without notice up to 60 s', async () => {
      const { store, revived } = await relaunchedSoon();

      expect(firstActive(store, revived, 10 + maxGapS)).toEqual([]);

      expect(store.get(id)!.session.state).toBe('recording');
    });

    it('goes on without notice if the points kept coming', async () => {
      const { store, revived } = await relaunchedSoon();
      for (let second = 14; second <= 130; second += 4) {
        revived.batch(fixAt(second, second / 2));
      }

      expect(firstActive(store, revived, 140)).toEqual([]);

      expect(store.get(id)!.session).toMatchObject({ state: 'recording', segment: 0 });
    });

    it('leaves an automatic pause alone: its silence adds no time', async () => {
      const store = await runAutoPausedByDeadRuntime();
      const revived = runtimeAt(store, store.get(id)!.updatedAt + 1000);
      revived.app.active = false;
      revived.batch({ ...fixAt(0, 1, 0), recordedAt: store.get(id)!.updatedAt + 2000 });
      expect(revived.origin.takenOver.has(id)).toBe(true);

      expect(firstActive(store, revived, 400)).toEqual([]);

      expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
    });

    it('does not touch a run whose process never died', async () => {
      const store = await runLeftByDeadRuntime();
      const alive = runtimeAt(store, at(0));
      alive.origin.written.add(id);
      alive.app.active = false;
      alive.batch(fixAt(10, 4));

      expect(firstActive(store, alive, 300)).toEqual([]);

      expect(store.get(id)!.session.state).toBe('recording');
    });
  });

  it('an auto-pause left by a dead runtime: within 10 s it is interrupted too', async () => {
    const store = await runAutoPausedByDeadRuntime();
    const revived = runtimeAt(store, at(300));
    revived.app.active = false;
    // A slow fix: the auto-pause goes on, written without a point.
    revived.batch(fixAt(300, 1, 0));
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'auto' });

    expect(firstActive(store, revived, 305)).toEqual([id]);

    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
  });

  it('a manual pause stays manual, even within 10 s', async () => {
    const store = await runLeftByDeadRuntime();
    const dead = runtimeAt(store, at(0));
    dead.origin.written.add(id);
    dead.clock.now = at(8);
    pauseRun(dead.deps, id);
    const revived = runtimeAt(store, at(300));
    revived.app.active = false;
    revived.batch(fixAt(300, 5));

    expect(firstActive(store, revived, 305)).toEqual([]);

    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'manual' });
  });

  it('evaluated once: a later call does nothing and does not open the store', async () => {
    const { store, revived } = await coldStartAfterLongGap();
    firstActive(store, revived, 300 + ruleDelayS + 1);
    const openStore = jest.fn(() => store);

    expect(
      resolveColdStart({
        runtime: revived.origin,
        openStore,
        now: at(320),
        maxDelayS: ruleDelayS,
        maxGapS,
      }),
    ).toEqual([]);
    expect(openStore).not.toHaveBeenCalled();
    expect(store.get(id)!.session.state).toBe('recording');
    // The first active stays the one that decided.
    expect(revived.origin.firstActiveAt).toBe(at(300 + ruleDelayS + 1));
  });

  it('active before the first batch: the batch, on screen, interrupts as before', async () => {
    const store = await runLeftByDeadRuntime();
    const revived = runtimeAt(store, at(300));
    const openStore = jest.fn(() => store);
    resolveColdStart({
      runtime: revived.origin,
      openStore,
      now: at(302),
      maxDelayS: ruleDelayS,
      maxGapS,
    });
    expect(openStore).not.toHaveBeenCalled();

    expect(revived.batch(fixAt(303, 5))).toMatchObject({ kind: 'interrupted' });
  });

  it('the first active is watched once, whether the app starts active or turns active later', () => {
    const listeners: ((state: string) => void)[] = [];
    const remove = jest.fn();
    const later = {
      currentState: 'background',
      addEventListener: (_: 'change', listener: (state: string) => void) => {
        listeners.push(listener);
        return { remove };
      },
    };
    const onFirstActive = jest.fn();
    watchFirstActive(later, onFirstActive);
    listeners.forEach((listener) => listener('background'));
    expect(onFirstActive).not.toHaveBeenCalled();
    listeners.forEach((listener) => listener('active'));
    listeners.forEach((listener) => listener('active'));
    expect(onFirstActive).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);

    const already = { ...later, currentState: 'active' };
    const onAlready = jest.fn();
    watchFirstActive(already, onAlready);
    expect(onAlready).toHaveBeenCalledTimes(1);
  });
});

describe('a location from before the runtime started proves nothing (A21s, #247, 31/12)', () => {
  /** The batch is processed at `now`, later than the time its fixes carry. */
  function lateBatch(store: RecordingStore, runtime: Runtime, now: number, ...seconds: number[]) {
    return processLocationBatch(
      store,
      id,
      seconds.map((second) => fixAt(second, second / 4)),
      () => at(now),
      { runtime: runtime.origin, isAppActive: () => runtime.app.active, maxGapS },
    );
  }

  function firstActive(store: RecordingStore, runtime: Runtime, seconds: number): string[] {
    return resolveColdStart({
      runtime: runtime.origin,
      openStore: () => store,
      now: at(seconds),
      maxDelayS: RECOVERY_COLD_START_MAX_S,
      maxGapS,
    });
  }

  function expectInterruptedAt(store: RecordingStore, seconds: number): void {
    const { session } = store.get(id)!;
    expect(session).toMatchObject({
      state: 'paused',
      pauseReason: 'interrupted',
      pausedAt: at(seconds),
    });
    expect(liveMetrics(session, at(500)).movingTimeS).toBe(seconds);
  }

  // Last point at 6 s, forced stop, reopened at 100 s; Android first delivers a location of 10 s.
  it('delivered after the first active: P-08 still interrupts the run', async () => {
    const store = await runLeftByDeadRuntime();
    const reopened = runtimeAt(store, at(100));
    firstActive(store, reopened, 101);
    lateBatch(store, reopened, 102, 10);

    reopened.clock.now = at(104);
    await recoverRun(reopened.deps, runnerId);

    expectInterruptedAt(store, 10);
  });

  it('delivered after the first active: the next new location interrupts the run', async () => {
    const store = await runLeftByDeadRuntime();
    const reopened = runtimeAt(store, at(100));
    firstActive(store, reopened, 101);
    lateBatch(store, reopened, 102, 10);

    expect(lateBatch(store, reopened, 103, 103)).toMatchObject({ kind: 'interrupted' });

    expectInterruptedAt(store, 10);
  });

  it.each([
    ['in one batch', [[10, 101]]],
    ['in two batches', [[10], [101]]],
  ])('an old and a new location before the first active, %s: interrupted', async (_, batches) => {
    const store = await runLeftByDeadRuntime();
    const reopened = runtimeAt(store, at(100));
    reopened.app.active = false;
    batches.forEach((seconds) => lateBatch(store, reopened, 101, ...seconds));

    expect(firstActive(store, reopened, 102)).toEqual([id]);

    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
    expect(liveMetrics(session, at(500)).movingTimeS).toBe(10);
  });

  it('relaunched by Android away from the screen: a new segment, the gap adds nothing', async () => {
    const store = await runLeftByDeadRuntime();
    const revived = runtimeAt(store, at(100));
    revived.app.active = false;
    lateBatch(store, revived, 101, 10);
    lateBatch(store, revived, 102, 102);

    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'recording', segment: 1 });
    expect(liveMetrics(session, at(110)).movingTimeS).toBe(18);
  });

  it('just after Resume, before the first point of the segment: interrupted too', async () => {
    const store = await runLeftByDeadRuntime();
    const before = runtimeAt(store, at(0));
    before.origin.written.add(id);
    before.clock.now = at(20);
    pauseRun(before.deps, id);
    before.clock.now = at(30);
    await resumeRun(before.deps, id);
    const reopened = runtimeAt(store, at(130));
    firstActive(store, reopened, 131);
    lateBatch(store, reopened, 132, 34);

    reopened.clock.now = at(134);
    await recoverRun(reopened.deps, runnerId);

    const { session } = store.get(id)!;
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
    // 6 s until the auto-pause before the manual one, and 4 s since Resume.
    expect(liveMetrics(session, at(500)).movingTimeS).toBe(10);
  });

  it('once a new location is stored, a later silence with the process alive is no false alarm', async () => {
    const store = await runLeftByDeadRuntime();
    const revived = runtimeAt(store, at(20));
    lateBatch(store, revived, 21, 10);
    lateBatch(store, revived, 24, 24);

    revived.clock.now = at(200);
    await expect(recoverRun(revived.deps, runnerId)).resolves.toMatchObject({
      kind: 'task_running',
    });
    expect(lateBatch(store, revived, 201, 201)).toMatchObject({ kind: 'processed', stored: 1 });
  });
});
