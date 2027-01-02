import {
  RecordingStoreError,
  type RecordingStore,
  type StoredRecording,
} from '@/storage/recordingStore';

import { interruptRecording } from './recordingSession';
import { isSilent, type RuntimeOrigin } from './runtimeOrigin';

/**
 * Cold start rule of D-93 (CTZ-33, Ashley, #247, 30/12). After a forced stop, the runner opens
 * the app and Android restores the location task while the process starts; its first batch can
 * arrive before the app is `active`, so it sees "away from the screen, long gap" and cuts a new
 * segment, as after a relaunch by Android. The first `active` of the runtime tells them apart,
 * once: soon after the runtime started (`maxDelayS`, `<=`) the runner opened the app, and the run
 * is interrupted, so P-08 shows «Tu carrera quedó en pausa»; later, Android relaunched it and the
 * run goes on. The points already stored stay in their new segment and the gap adds nothing; a
 * manual pause never becomes a candidate (`isColdStartCandidate`).
 *
 * The delay alone misses a phone that brings the process back right after a forced stop, stores one
 * point within `maxGapS` and then stops locating (Galaxy A21s, #247, 30/12): the run looks alive and
 * the silence would count. So a run this runtime took over (`takenOver`) that has had no point for
 * longer than `maxGapS` is interrupted too, however long ago the runtime started. An automatic
 * pause is left alone: its silence adds no time.
 *
 * It runs at the app's first `active` and not when P-08 opens, because the app opens on «Mapa».
 */
export type ColdStartDependencies = {
  runtime: RuntimeOrigin;
  /** Opened only when a run waits for the decision. */
  openStore: () => RecordingStore;
  /** When the app reached `active` for the first time in this runtime. */
  now: number;
  /** `RECOVERY_COLD_START_MAX_S`. */
  maxDelayS: number;
  /** `RECOVERY_MAX_GAP_S`. */
  maxGapS: number;
};

/**
 * Decides the runs left to the first `active` and returns the ones it interrupted. Only the first
 * call of a runtime does anything. It never throws: a run it cannot read or write is left as it is.
 */
export function resolveColdStart(dependencies: ColdStartDependencies): string[] {
  const { runtime, now, maxDelayS, maxGapS } = dependencies;
  if (runtime.firstActiveAt !== null) {
    return [];
  }
  runtime.firstActiveAt = now;
  const openedByRunner = now - runtime.startedAt <= maxDelayS * 1000;
  const coldStarts = new Set(openedByRunner ? runtime.coldStartCandidates : []);
  const candidates = [...new Set([...coldStarts, ...runtime.takenOver])];
  runtime.coldStartCandidates.clear();
  runtime.takenOver.clear();
  if (candidates.length === 0) {
    return [];
  }
  let store: RecordingStore;
  try {
    store = dependencies.openStore();
  } catch {
    return [];
  }
  return candidates.filter((clientId) =>
    interruptCandidate(
      store,
      clientId,
      now,
      (run) => coldStarts.has(clientId) || isSilent(run, now, maxGapS),
    ),
  );
}

/** Interrupts one run if `applies` and it is still recording or auto-paused; retries once on `stale`. */
function interruptCandidate(
  store: RecordingStore,
  clientId: string,
  now: number,
  applies: (run: StoredRecording) => boolean,
): boolean {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const run = store.get(clientId);
      if (!run || !applies(run)) {
        return false;
      }
      const { state, pauseReason } = run.session;
      if (!(state === 'recording' || (state === 'paused' && pauseReason === 'auto'))) {
        return false;
      }
      store.saveSession(clientId, interruptRecording(run.session), run.version, now);
      return true;
    } catch (error) {
      if (!(error instanceof RecordingStoreError && error.code === 'stale')) {
        return false;
      }
    }
  }
  return false;
}

type AppStateLike = {
  currentState: string | null;
  addEventListener: (type: 'change', listener: (state: string) => void) => { remove: () => void };
};

/**
 * Calls `onFirstActive` once, the first time the app is `active` in this runtime: now, if it
 * already is, or on the first change to `active`. A runtime Android relaunches without a screen
 * may never get there.
 */
export function watchFirstActive(appState: AppStateLike, onFirstActive: () => void): void {
  if (appState.currentState === 'active') {
    onFirstActive();
    return;
  }
  let done = false;
  const subscription = appState.addEventListener('change', (state) => {
    if (done || state !== 'active') {
      return;
    }
    done = true;
    subscription.remove();
    onFirstActive();
  });
}
