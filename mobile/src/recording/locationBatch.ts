import { RecordingStoreError, type RecordingStore } from '@/storage/recordingStore';

import {
  applyLocation,
  type AutoPauseSettings,
  type LocationFix,
  type RecordingSession,
} from './recordingSession';

/**
 * What happened to a batch of fixes from the location task (CTZ-33, LLD §5.1).
 * - `no_recording`: there is no run with that clientId (removed, or never created).
 * - `not_recording`: the run is finished or was never started; the remaining fixes are ignored.
 * - `processed`: every fix was stored, applied without a new point (pause) or discarded.
 * - `failed`: the store threw; the fixes before the error are already stored. The caller records
 *   `error`: a `RecordingDatabaseError` means the run on disk needs attention, not a retry.
 * `stored` counts points written and `discarded` fixes the run had already seen.
 */
export type LocationBatchResult =
  | { kind: 'no_recording'; stored: number; discarded: number }
  | { kind: 'not_recording'; state: RecordingSession['state']; stored: number; discarded: number }
  | { kind: 'processed'; version: number; stored: number; discarded: number }
  | { kind: 'failed'; error: unknown; stored: number; discarded: number };

type Current = { session: RecordingSession; version: number };

/** The newest moment the session has already seen a fix for. */
function lastSeenAt(session: RecordingSession): number | null {
  const times = [session.lastPoint?.recordedAt, session.lastFixWhilePaused?.recordedAt].filter(
    (time): time is number => typeof time === 'number',
  );
  return times.length > 0 ? Math.max(...times) : null;
}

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
 * fresh session and retries once. A fix the run has already seen (same or older time than its
 * last point) is discarded, so a batch delivered twice adds nothing.
 *
 * It never throws: errors come back in a `failed` result for the caller to record.
 */
export function processLocationBatch(
  store: RecordingStore,
  clientId: string,
  fixes: readonly LocationFix[],
  now: () => number = Date.now,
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
      current: { session: recording.session, version: recording.version },
      autoPause: recording.autoPause,
    };
  }

  /** Applies one fix and writes the result; returns the new state, or `discarded`. */
  function applyAndWrite(
    from: Current,
    fix: LocationFix,
    autoPause: AutoPauseSettings,
  ): Current | 'discarded' {
    const seenAt = lastSeenAt(from.session);
    if (seenAt !== null && fix.recordedAt <= seenAt) {
      return 'discarded';
    }
    const result = applyLocation(from.session, fix, autoPause);
    if (!result.point && result.session === from.session) {
      // Nothing changed (manual pause): no write, no new version.
      return from;
    }
    const version = result.point
      ? store.appendPoint(clientId, result.point, result.session, from.version, now())
      : store.saveSession(clientId, result.session, from.version, now());
    if (result.point) {
      stored += 1;
    }
    return { session: result.session, version };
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

  let state: { current: Current; autoPause: AutoPauseSettings };
  try {
    const first = read();
    if ('kind' in first) {
      return first;
    }
    state = first;
  } catch (error) {
    return failure(error);
  }

  const ordered = [...fixes].sort((a, b) => a.recordedAt - b.recordedAt);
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
