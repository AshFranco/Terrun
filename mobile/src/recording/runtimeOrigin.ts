import type { RecordingSession } from './recordingSession';

/**
 * Which JS runtime is writing the run (CTZ-33, #247). `mobile/index.ts` imports this module before
 * the location task, so `startedAt` is taken before the task or P-08 can write anything.
 *
 * `hasStartedLocationUpdatesAsync` is true again after a forced stop, because expo-task-manager
 * restores the task from its saved registry when a new process starts; so "the task is running"
 * does not prove the app survived. What does: a run still recording, or auto-paused, whose last
 * write is older than this runtime was left by one that died. A manual pause is left alone: the
 * runner chose it, and it only ends when the runner resumes or finishes. What the first write
 * does with such a run depends on the gap and on the screen (`decideFirstWrite`, D-93). Only the
 * first write of each runtime compares the times; after a write this runtime knows the run is its
 * own, so a later clock adjustment cannot raise a false alarm.
 *
 * `startedAt` is when the JS runtime loaded the bundle, not the Android process: the task and P-08
 * share one runtime, but a headless runtime that Android destroys and starts again gets a new one.
 */
export type RuntimeOrigin = {
  readonly startedAt: number;
  /** Runs this runtime has already written. */
  readonly written: Set<string>;
  /**
   * Runs a dead runtime left to which this one has only added locations from before it started.
   * After a reopening Android can deliver first a location of the old process, seconds after the
   * last point (Galaxy A21s, #247, 31/12): it says nothing about the time the app was dead, so
   * these runs still count as left by a dead runtime.
   */
  readonly unconfirmed: Set<string>;
  /**
   * Runs whose first write in this runtime was away from the screen after a long gap, before the
   * app was ever active: the first `active` decides what happens to them (`resolveColdStart`).
   */
  readonly coldStartCandidates: Set<string>;
  /**
   * Runs a dead runtime left recording that this one went on writing before the app was ever
   * active. If they have gone silent by the first `active`, they are interrupted (`isSilent`).
   */
  readonly takenOver: Set<string>;
  /** When the app was first active in this runtime; null until then. */
  firstActiveAt: number | null;
};

export function createRuntimeOrigin(startedAt: number): RuntimeOrigin {
  return {
    startedAt,
    written: new Set(),
    unconfirmed: new Set(),
    coldStartCandidates: new Set(),
    takenOver: new Set(),
    firstActiveAt: null,
  };
}

/** The app's runtime; the tests create their own. */
export const APP_RUNTIME = createRuntimeOrigin(Date.now());

type StoredRun = { clientId: string; session: RecordingSession; updatedAt: number };

/**
 * True when the run was left recording or auto-paused by a runtime that died: this runtime has
 * not written it yet, or only with older locations (`unconfirmed`), and its last write is older
 * than this runtime. What happens to it then is
 * `decideFirstWrite`'s choice (D-93).
 */
export function isLeftByDeadRuntime(origin: RuntimeOrigin, run: StoredRun): boolean {
  const { state, pauseReason } = run.session;
  return (
    !origin.written.has(run.clientId) &&
    (state === 'recording' || (state === 'paused' && pauseReason === 'auto')) &&
    (run.updatedAt < origin.startedAt || origin.unconfirmed.has(run.clientId))
  );
}

/**
 * What the first write of a runtime does with a run (CTZ-33, D-93):
 * - `own`: this runtime already wrote it, or no dead runtime left it running.
 * - `continue`: a dead runtime left it, but the gap is short (up to `maxGapS`, `<=`): the app's
 *   process came back quickly (Android restarted it, or the runtime was recreated) and the run
 *   goes on in the same segment. An auto-pause left away from the screen also goes on as it is,
 *   and resumes on movement.
 * - `new_segment`: a longer gap with the app away from the screen; the run goes on in a new
 *   segment from the first new point, the gap marked (`splitAtGap`), and the gap adds no distance
 *   or time.
 * - `interrupt`: a longer gap with the app on screen, as after a forced stop: the run pauses as
 *   `interrupted` and P-08 shows the notice.
 */
export type FirstWriteDecision = 'own' | 'continue' | 'new_segment' | 'interrupt';

export type FirstWriteContext = {
  /**
   * When the gap ends: the time of the new point (`recordedAt` of the fix) in the location task,
   * or now in P-08, which has no point.
   */
  newPointAt: number;
  /** Whether the app is on screen now. */
  isAppActive: boolean;
  /** Longest gap, in seconds, that stays in the same segment (`RECOVERY_MAX_GAP_S`). */
  maxGapS: number;
};

/**
 * When the gap starts (D-93): the last point of the current segment; if the segment has no point
 * yet, the start of its span; in an automatic pause without points, when the pause began. The last
 * write is only the fallback for a run with none of them.
 *
 * Mixed clocks: a point's time is the time Android gives the location (GNSS or network), while the
 * start of a span, the start of a pause and P-08's now come from the phone's clock. They can differ
 * by a few seconds, so a gap very close to the threshold may fall on either side. Nothing corrects
 * it; the threshold is far larger than that difference.
 */
function gapStartedAt(run: StoredRun): number {
  const { lastPoint, spanStartedAt, pausedAt } = run.session;
  return lastPoint?.recordedAt ?? spanStartedAt ?? pausedAt ?? run.updatedAt;
}

export function decideFirstWrite(
  origin: RuntimeOrigin,
  run: StoredRun,
  context: FirstWriteContext,
): FirstWriteDecision {
  if (!isLeftByDeadRuntime(origin, run)) {
    return 'own';
  }
  if (context.newPointAt - gapStartedAt(run) <= context.maxGapS * 1000) {
    return 'continue';
  }
  if (context.isAppActive) {
    return 'interrupt';
  }
  return run.session.state === 'recording' ? 'new_segment' : 'continue';
}

/**
 * True when this write is the cold start case of D-93 (Ashley, #247, 30/12): a dead runtime left
 * the run recording or auto-paused, the gap is longer than `maxGapS`, and the app has not been
 * active yet in this runtime. `decideFirstWrite` still cuts the segment (or keeps the auto-pause);
 * the first `active` then decides whether the runner opened the app (`resolveColdStart`).
 */
export function isColdStartCandidate(
  origin: RuntimeOrigin,
  run: StoredRun,
  context: FirstWriteContext,
): boolean {
  return (
    origin.firstActiveAt === null &&
    !context.isAppActive &&
    isLeftByDeadRuntime(origin, run) &&
    context.newPointAt - gapStartedAt(run) > context.maxGapS * 1000
  );
}

/** True when a run still recording has had no point for longer than `maxGapS` (D-93). */
export function isSilent(run: StoredRun, now: number, maxGapS: number): boolean {
  return run.session.state === 'recording' && now - gapStartedAt(run) > maxGapS * 1000;
}

/** Records that this runtime wrote the run. Call it after every successful write but a fix's. */
export function noteWrite(origin: RuntimeOrigin, clientId: string): void {
  origin.written.add(clientId);
  origin.unconfirmed.delete(clientId);
}

/**
 * Records that this runtime wrote a fix. Only a fix recorded since the runtime started makes the
 * run its own: an older one leaves a dead runtime's run `unconfirmed`, so the next write measures
 * the gap again. `wasLeft`: `isLeftByDeadRuntime` before the write.
 */
export function noteFixWrite(
  origin: RuntimeOrigin,
  clientId: string,
  recordedAt: number,
  wasLeft: boolean,
): void {
  if (wasLeft && recordedAt < origin.startedAt) {
    origin.unconfirmed.add(clientId);
    return;
  }
  noteWrite(origin, clientId);
}
