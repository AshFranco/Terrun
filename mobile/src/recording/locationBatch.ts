import { RecordingStoreError, type RecordingStore } from '@/storage/recordingStore';

import {
  applyLocation,
  interruptRecording,
  isOutdatedFix,
  splitAtGap,
  type AutoPauseSettings,
  type LocationFix,
  type RecordingSession,
} from './recordingSession';
import {
  decideFirstWrite,
  isColdStartCandidate,
  isLeftByDeadRuntime,
  noteFixWrite,
  noteWrite,
  type FirstWriteDecision,
  type RuntimeOrigin,
} from './runtimeOrigin';

/**
 * What happened to a batch of fixes from the location task (CTZ-33, LLD §5.1).
 * - `no_recording`: there is no run with that clientId (removed, or never created).
 * - `not_recording`: the run is finished or was never started; the remaining fixes are ignored.
 * - `processed`: every fix was stored, applied without a new point (pause) or discarded.
 * - `interrupted`: a runtime that died left the run recording or auto-paused, the gap since its
 *   last point is longer than the threshold and the app is on screen (`decideFirstWrite`); it is
 *   now paused as `interrupted` and the batch is ignored, like every fix until the runner resumes.
 * - `failed`: the store threw; the fixes before the error are already stored. The caller records
 *   `error`: a `RecordingDatabaseError` means the run on disk needs attention, not a retry.
 * `stored` counts points written and `discarded` outdated fixes.
 */
export type LocationBatchResult =
  | { kind: 'no_recording'; stored: number; discarded: number }
  | { kind: 'not_recording'; state: RecordingSession['state']; stored: number; discarded: number }
  | { kind: 'processed'; version: number; stored: number; discarded: number }
  | { kind: 'interrupted'; version: number; stored: number; discarded: number }
  | { kind: 'failed'; error: unknown; stored: number; discarded: number };

type Current = { session: RecordingSession; version: number; updatedAt: number };

/** What the first write of a runtime needs to decide on a run a dead runtime left (D-93). */
export type BatchRecovery = {
  runtime: RuntimeOrigin;
  isAppActive: () => boolean;
  /** Longest gap, in seconds, that stays in the same segment (`RECOVERY_MAX_GAP_S`). */
  maxGapS: number;
};

function isActive(session: RecordingSession): boolean {
  return session.state === 'recording' || session.state === 'paused';
}

function storeErrorCode(error: unknown): RecordingStoreError['code'] | null {
  return error instanceof RecordingStoreError ? error.code : null;
}

/**
 * Applies a batch of fixes to the stored run and writes each result right away, the way the
 * background location task does. The auto-pause settings are the ones the run stored when it
 * started. Each write names the version it was computed from; on `stale` (another writer, such as
 * the open screen, stored something in between) it reads the run again, applies the fix to the
 * fresh session and retries once. A fix the run has already seen, or from before the current span
 * started, is discarded (`isOutdatedFix`), so a batch delivered twice adds nothing.
 *
 * With `recovery`, the first write of a runtime first decides what to do with a run a dead runtime
 * left (`decideFirstWrite`): go on, cut the segment at the gap before the first fix, or interrupt
 * it. The gap ends at the time of the first fix the run can use. The app always passes it; tests of
 * other rules leave it out.
 *
 * It never throws: errors come back in a `failed` result for the caller to record.
 */
export function processLocationBatch(
  store: RecordingStore,
  clientId: string,
  fixes: readonly LocationFix[],
  now: () => number = Date.now,
  recovery: BatchRecovery | null = null,
): LocationBatchResult {
  let stored = 0;
  let discarded = 0;
  const counts = () => ({ stored, discarded });

  /** Reads the run; a missing or inactive run ends the batch with that result. */
  function read(): { current: Current; autoPause: AutoPauseSettings } | LocationBatchResult {
    const recording = store.get(clientId);
    if (!recording) {
      return { kind: 'no_recording', ...counts() };
    }
    if (!isActive(recording.session)) {
      return { kind: 'not_recording', state: recording.session.state, ...counts() };
    }
    return {
      current: {
        session: recording.session,
        version: recording.version,
        updatedAt: recording.updatedAt,
      },
      autoPause: recording.autoPause,
    };
  }

  /** Applies one fix and writes the result; returns the new state, or `discarded`. */
  function applyAndWrite(
    from: Current,
    fix: LocationFix,
    autoPause: AutoPauseSettings,
  ): Current | 'discarded' {
    if (isOutdatedFix(from.session, fix)) {
      return 'discarded';
    }
    const session =
      decide(from, fix.recordedAt) === 'new_segment'
        ? splitAtGap(from.session, fix.recordedAt, 'process_restart')
        : from.session;
    const result = applyLocation(session, fix, autoPause);
    if (!result.point && result.session === from.session) {
      // Nothing changed (manual pause): no write, no new version.
      return from;
    }
    const coldStart = isColdStart(from, fix.recordedAt);
    const wasLeft = isLeft(from);
    const writtenAt = now();
    const version = result.point
      ? store.appendPoint(clientId, result.point, result.session, from.version, writtenAt)
      : store.saveSession(clientId, result.session, from.version, writtenAt);
    if (recovery) {
      const { runtime } = recovery;
      if (coldStart) {
        runtime.coldStartCandidates.add(clientId);
      }
      if (wasLeft && runtime.firstActiveAt === null) {
        runtime.takenOver.add(clientId);
      }
      noteFixWrite(runtime, clientId, fix.recordedAt, wasLeft);
    }
    if (result.point) {
      stored += 1;
    }
    return { session: result.session, version, updatedAt: writtenAt };
  }

  function wrote(): void {
    if (recovery) {
      noteWrite(recovery.runtime, clientId);
    }
  }

  /** `newPointAt`: the time of the fix that ends the gap (`decideFirstWrite`). */
  function decide(from: Current, newPointAt: number): FirstWriteDecision {
    if (!recovery) {
      return 'own';
    }
    return decideFirstWrite(
      recovery.runtime,
      { clientId, ...from },
      { newPointAt, isAppActive: recovery.isAppActive(), maxGapS: recovery.maxGapS },
    );
  }

  /** Whether this write leaves the run to the first `active` (`isColdStartCandidate`, D-93). */
  function isColdStart(from: Current, newPointAt: number): boolean {
    if (!recovery) {
      return false;
    }
    return isColdStartCandidate(
      recovery.runtime,
      { clientId, ...from },
      { newPointAt, isAppActive: recovery.isAppActive(), maxGapS: recovery.maxGapS },
    );
  }

  /** Whether the run is still one a dead runtime left (`isLeftByDeadRuntime`). */
  function isLeft(from: Current): boolean {
    return recovery !== null && isLeftByDeadRuntime(recovery.runtime, { clientId, ...from });
  }

  /**
   * Interrupts the run when the first write decides so; returns its new version, or null. The gap
   * ends at the first fix of the batch the run can use, or now if it can use none.
   */
  function interruptIfDecided(from: Current): number | null {
    const firstUsable = ordered.find((fix) => !isOutdatedFix(from.session, fix));
    if (decide(from, firstUsable?.recordedAt ?? now()) !== 'interrupt') {
      return null;
    }
    const version = store.saveSession(
      clientId,
      interruptRecording(from.session),
      from.version,
      now(),
    );
    wrote();
    return version;
  }

  /** Maps a store error to the result it ends the batch with. */
  function failure(error: unknown): LocationBatchResult {
    switch (storeErrorCode(error)) {
      case 'not_found':
        return { kind: 'no_recording', ...counts() };
      case 'finished':
        return { kind: 'not_recording', state: 'finished', ...counts() };
      default:
        return { kind: 'failed', error, ...counts() };
    }
  }

  const ordered = [...fixes].sort((a, b) => a.recordedAt - b.recordedAt);
  let state: { current: Current; autoPause: AutoPauseSettings };
  try {
    const first = read();
    if ('kind' in first) {
      return first;
    }
    state = first;
    let interrupted: number | null;
    try {
      interrupted = interruptIfDecided(state.current);
    } catch (error) {
      if (storeErrorCode(error) !== 'stale') {
        throw error;
      }
      // The screen wrote in between, in this runtime: after a fresh read the run is its own.
      const fresh = read();
      if ('kind' in fresh) {
        return fresh;
      }
      state = fresh;
      interrupted = interruptIfDecided(state.current);
    }
    if (interrupted !== null) {
      return { kind: 'interrupted', version: interrupted, ...counts() };
    }
  } catch (error) {
    return failure(error);
  }

  for (const fix of ordered) {
    try {
      let next: Current | 'discarded';
      try {
        next = applyAndWrite(state.current, fix, state.autoPause);
      } catch (error) {
        if (storeErrorCode(error) !== 'stale') {
          throw error;
        }
        const fresh = read();
        if ('kind' in fresh) {
          return fresh;
        }
        state = fresh;
        // Second and last try: a second `stale` ends the batch as `failed`.
        next = applyAndWrite(state.current, fix, state.autoPause);
      }
      if (next === 'discarded') {
        discarded += 1;
      } else {
        state = { ...state, current: next };
      }
    } catch (error) {
      return failure(error);
    }
  }
  return { kind: 'processed', version: state.current.version, ...counts() };
}
