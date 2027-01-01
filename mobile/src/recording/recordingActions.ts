import {
  RecordingStoreError,
  type RecordingStore,
  type StoredRecording,
} from '@/storage/recordingStore';

import {
  createRecordingSession,
  finishRecording,
  interruptRecording,
  pauseRecording,
  resumeRecording,
  startRecording,
  type AutoPauseSettings,
  type RecordingSession,
} from './recordingSession';
import { settleSession } from './recordingView';
import {
  decideFirstWrite,
  noteWrite,
  type FirstWriteDecision,
  type RuntimeOrigin,
} from './runtimeOrigin';

/**
 * What P-08's buttons do to the stored run (CTZ-33, LLD §5.1). The location task writes points and
 * the screen writes actions; both name the version they read, and a `stale` write (the other one
 * wrote in between) reads the run again and retries once (D-86). There is no way to hand a screen
 * action to the task, so this replaces the "single writer" note of the #247 review.
 */

/** The background location updates of the tracker (`recordingLocation.ts` in the app). */
export type RecordingLocationService = {
  /**
   * Starts the updates. Idempotent: with the task already registered it only updates its options
   * and, with the app in the foreground, starts the foreground service if it is missing.
   */
  start(): Promise<void>;
  /** Stops the updates if they are running; never throws when they are not. */
  stop(): Promise<void>;
  /**
   * True while the task is registered. After a forced stop expo-task-manager registers it again
   * in the new process, without the foreground service, so this does not prove the app survived:
   * `runtimeOrigin.ts` does.
   */
  isRunning(): Promise<boolean>;
};

export type RecordingActionDependencies = {
  store: RecordingStore;
  location: RecordingLocationService;
  newClientId: () => string;
  now: () => number;
  /** True with the app in the foreground, the only time Android lets the service start. */
  isAppActive: () => boolean;
  runtime: RuntimeOrigin;
  /** Longest gap, in seconds, that stays in the same segment after a dead runtime (D-93). */
  recoveryMaxGapS: number;
};

export type StartRunResult =
  | { kind: 'started'; clientId: string }
  | { kind: 'no_user' }
  | { kind: 'already_unfinished'; clientId: string }
  | { kind: 'location_failed'; error: unknown };

export type RunActionResult =
  | { kind: 'saved'; version: number }
  | { kind: 'unchanged' }
  | { kind: 'not_found' }
  | { kind: 'location_failed'; error: unknown };

export type RecoverRunResult =
  | { kind: 'none' }
  | { kind: 'task_running'; clientId: string }
  | { kind: 'already_recovered'; clientId: string }
  | { kind: 'recovered'; clientId: string };

/**
 * Creates the run for the signed-in runner and starts the location updates. Without a user it
 * does nothing: a run always has an owner (D-86). If the updates fail to start, the run (still
 * without points) is removed, so no empty run is left behind.
 */
export async function startRun(
  dependencies: RecordingActionDependencies,
  userId: string | null,
  autoPause: AutoPauseSettings,
): Promise<StartRunResult> {
  if (!userId) {
    return { kind: 'no_user' };
  }
  const { store } = dependencies;
  const existing = store.findUnfinished(userId);
  if (existing) {
    return { kind: 'already_unfinished', clientId: existing.clientId };
  }
  const now = dependencies.now();
  const clientId = dependencies.newClientId();
  store.create(clientId, userId, startRecording(createRecordingSession(), now), autoPause, now);
  noteWrite(dependencies.runtime, clientId);
  try {
    await dependencies.location.start();
  } catch (error) {
    store.remove(clientId);
    return { kind: 'location_failed', error };
  }
  return { kind: 'started', clientId };
}

/** Manual pause. The location updates keep running, so the notification stays. */
export function pauseRun(
  dependencies: RecordingActionDependencies,
  clientId: string,
): RunActionResult {
  return saveAction(dependencies, clientId, pauseRecording);
}

/**
 * Resumes a manual, automatic or interrupted pause. After a forced close the location updates
 * may be stopped, so they start again first; if they cannot, the run stays paused. If they are
 * running they start again anyway, so the foreground service is back (`ensureForegroundService`).
 */
export async function resumeRun(
  dependencies: RecordingActionDependencies,
  clientId: string,
): Promise<RunActionResult> {
  if (await dependencies.location.isRunning()) {
    await ensureForegroundService(dependencies);
  } else {
    try {
      await dependencies.location.start();
    } catch (error) {
      return { kind: 'location_failed', error };
    }
  }
  return saveAction(dependencies, clientId, resumeRecording);
}

/** Stops the location updates and finishes the run; it stays stored for the upload (CTZ-34). */
export async function finishRun(
  dependencies: RecordingActionDependencies,
  clientId: string,
): Promise<RunActionResult> {
  try {
    await dependencies.location.stop();
  } catch {
    // A batch that still arrives finds the run finished and adds nothing (`not_recording`).
  }
  return saveAction(dependencies, clientId, finishRecording);
}

/**
 * On opening P-08 the run is interrupted if it is unfinished and either the location task is not
 * running, or the first write of this runtime decides so (`decideFirstWrite`, D-93): a dead runtime
 * left it running, more than the threshold has passed since its last point and the app is on
 * screen, as after a forced stop. Android restores the task after a forced stop, so a running task
 * alone does not prove the app survived. Then the screen offers to resume or finish. Otherwise the
 * run is left to the task (#247 review), and the foreground service starts again. An interrupted
 * run stores nothing, so its location updates stop, with their notification, until the runner
 * resumes (Diana, #313, 31/12).
 */
export async function recoverRun(
  dependencies: RecordingActionDependencies,
  userId: string,
): Promise<RecoverRunResult> {
  const run = dependencies.store.findUnfinished(userId);
  if (!run) {
    return { kind: 'none' };
  }
  const isRunning = await dependencies.location.isRunning();
  if (run.session.pauseReason === 'interrupted') {
    await stopUpdates(dependencies, isRunning);
    return { kind: 'already_recovered', clientId: run.clientId };
  }
  // `saveAction` reads the run again and interrupts it if a dead runtime left it running. A run
  // the decision lets go on, or cuts at the task's next fix, is left to the task.
  if (isRunning && firstWriteDecision(dependencies, run) !== 'interrupt') {
    await ensureForegroundService(dependencies);
    return { kind: 'task_running', clientId: run.clientId };
  }
  saveAction(dependencies, run.clientId, (session) => interruptRecording(session), false);
  await stopUpdates(dependencies, isRunning);
  return { kind: 'recovered', clientId: run.clientId };
}

/** Stops the updates of an interrupted run; if it fails, its fixes are ignored until it resumes. */
async function stopUpdates(
  dependencies: RecordingActionDependencies,
  isRunning: boolean,
): Promise<void> {
  if (!isRunning) {
    return;
  }
  try {
    await dependencies.location.stop();
  } catch {
    // Resuming starts them again either way.
  }
}

/**
 * What `recoverRun` does to the foreground service, for when P-08 opened before the app was
 * active (a cold start) and so could not start it: with an unfinished run that is not interrupted
 * and the location task running, the updates start again. The screen calls it on the first change to active.
 */
export async function restartForegroundService(
  dependencies: RecordingActionDependencies,
  userId: string,
): Promise<void> {
  const run = dependencies.store.findUnfinished(userId);
  if (
    !run ||
    run.session.pauseReason === 'interrupted' ||
    !(await dependencies.location.isRunning())
  ) {
    return;
  }
  await ensureForegroundService(dependencies);
}

/**
 * Starts the location updates again, which only brings back the foreground service if it is
 * missing: after a forced stop Android restores the task in the background, where the service
 * cannot start (expo-location's `maybeStartForegroundService`). Only with the app in the
 * foreground; a failure leaves the updates as they were.
 */
async function ensureForegroundService(dependencies: RecordingActionDependencies): Promise<void> {
  if (!dependencies.isAppActive()) {
    return;
  }
  try {
    await dependencies.location.start();
  } catch {
    // The task is still registered and receiving locations; the next resume tries again.
  }
}

/**
 * What the first write of this runtime does with the run (`decideFirstWrite`, D-93). P-08 has no
 * new point, so the gap ends now.
 */
function firstWriteDecision(
  dependencies: RecordingActionDependencies,
  run: StoredRecording,
): FirstWriteDecision {
  return decideFirstWrite(dependencies.runtime, run, {
    newPointAt: dependencies.now(),
    isAppActive: dependencies.isAppActive(),
    maxGapS: dependencies.recoveryMaxGapS,
  });
}

/**
 * Applies an action to the stored session and saves it with the version it read; on `stale` it
 * reads again and retries once. Before the action the session is settled as of now (an automatic
 * pause the task has not stored yet), so what is saved matches what the screen showed. A run the
 * first write of this runtime would interrupt or cut (`decideFirstWrite`) is first interrupted
 * instead, so the time the app was dead never counts.
 */
function saveAction(
  dependencies: RecordingActionDependencies,
  clientId: string,
  action: (session: RecordingSession, now: number) => RecordingSession,
  settle = true,
): RunActionResult {
  const { store } = dependencies;
  for (let attempt = 0; ; attempt += 1) {
    const run = store.get(clientId);
    if (!run) {
      return { kind: 'not_found' };
    }
    const now = dependencies.now();
    const decision = firstWriteDecision(dependencies, run);
    // P-08 has no fix to start a new segment at; a long gap away from the screen pauses too.
    const current =
      decision === 'interrupt' || decision === 'new_segment'
        ? interruptRecording(run.session)
        : settle
          ? settleSession(run.session, now, run.autoPause)
          : run.session;
    const next = action(current, now);
    if (next === run.session) {
      return { kind: 'unchanged' };
    }
    try {
      const version = store.saveSession(clientId, next, run.version, now);
      noteWrite(dependencies.runtime, clientId);
      return { kind: 'saved', version };
    } catch (error) {
      if (attempt === 0 && error instanceof RecordingStoreError && error.code === 'stale') {
        continue;
      }
      throw error;
    }
  }
}
