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
};

export function createRuntimeOrigin(startedAt: number): RuntimeOrigin {
  return { startedAt, written: new Set() };
}

/** The app's runtime; the tests create their own. */
export const APP_RUNTIME = createRuntimeOrigin(Date.now());

type StoredRun = { clientId: string; session: RecordingSession; updatedAt: number };

/**
 * True when the run was left recording or auto-paused by a runtime that died: this runtime has
 * not written it yet and its last write is older than this runtime. The caller marks it as
 * interrupted, so an auto-pause cannot resume on its own without the foreground service.
 */
export function isLeftByDeadRuntime(origin: RuntimeOrigin, run: StoredRun): boolean {
  const { state, pauseReason } = run.session;
  return (
    !origin.written.has(run.clientId) &&
    (state === 'recording' || (state === 'paused' && pauseReason === 'auto')) &&
    run.updatedAt < origin.startedAt
  );
}

/**
 * What the first write of a runtime does with a run (CTZ-33, D-93):
 * - `own`: this runtime already wrote it, or no dead runtime left it running.
 * - `continue`: a dead runtime left it, but its last write is recent (`maxGapS`): the app's
 *   process came back quickly (Android restarted the service, or the runtime was recreated) and
 *   the run goes on in the same segment.
 * - `new_segment`: a long gap with the app away from the screen; the run goes on in a new segment
 *   from the first fix, the gap marked (`splitAtGap`). An auto-pause stays as it is instead.
 * - `interrupt`: a long gap with the app on screen, as after a forced stop: the run pauses as
 *   `interrupted` and the runner chooses. Also any gap with the app away from the screen when the
 *   foreground service does not come back after a restart (`serviceSurvivesRestart` false).
 */
export type FirstWriteDecision = 'own' | 'continue' | 'new_segment' | 'interrupt';

export type FirstWriteContext = {
  /** When this write happens. */
  now: number;
  /** Whether the app is on screen now. */
  isAppActive: boolean;
  /** Longest gap bridged in the same segment (`recoveryFallback.ts` until there is a setting). */
  maxGapS: number;
  /** Whether Android restores the foreground service after a crash (`recoveryFallback.ts`). */
  serviceSurvivesRestart: boolean;
};

export function decideFirstWrite(
  origin: RuntimeOrigin,
  run: StoredRun,
  context: FirstWriteContext,
): FirstWriteDecision {
  if (!isLeftByDeadRuntime(origin, run)) {
    return 'own';
  }
  if (!context.isAppActive && !context.serviceSurvivesRestart) {
    return 'interrupt';
  }
  if (context.now - run.updatedAt < context.maxGapS * 1000) {
    return 'continue';
  }
  if (context.isAppActive) {
    return 'interrupt';
  }
  return run.session.state === 'recording' ? 'new_segment' : 'continue';
}

/** Records that this runtime wrote the run. Call it after every successful write. */
export function noteWrite(origin: RuntimeOrigin, clientId: string): void {
  origin.written.add(clientId);
}
