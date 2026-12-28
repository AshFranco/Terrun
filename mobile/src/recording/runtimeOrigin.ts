import type { RecordingSession } from './recordingSession';

/**
 * Which JS runtime is writing the run (CTZ-33, #247). `mobile/index.ts` imports this module before
 * the location task, so `startedAt` is taken before the task or P-08 can write anything.
 *
 * `hasStartedLocationUpdatesAsync` is true again after a forced stop, because expo-task-manager
 * restores the task from its saved registry when a new process starts; so "the task is running"
 * does not prove the app survived. What does: a run still recording, or auto-paused, whose last
 * write is older than this runtime was left by one that died. A manual pause is left alone: the
 * runner chose it, and it only ends when the runner resumes or finishes. Only the first write of
 * each runtime compares the times;
 * after a write this runtime knows the run is its own, so a later clock adjustment cannot raise a
 * false alarm.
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

/** Records that this runtime wrote the run. Call it after every successful write. */
export function noteWrite(origin: RuntimeOrigin, clientId: string): void {
  origin.written.add(clientId);
}
