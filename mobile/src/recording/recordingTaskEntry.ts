import { AppState } from 'react-native';

import { getRecordingStore } from '@/storage/recordingStoreInstance';

import { watchFirstActive } from './coldStart';
import { handleFirstActive } from './firstActive';
import { recordingLocationService } from './recordingLocation';
import { registerRecordingTask, type RecordingTaskOutcome } from './recordingTask';
import { RECOVERY_COLD_START_MAX_S, RECOVERY_MAX_GAP_S } from './recoveryFallback';
import { APP_RUNTIME } from './runtimeOrigin';
import { speakVoiceCue } from './voiceCueSpeaker';

/**
 * Defines the tracker's location task with the real SQLite store (CTZ-33, D-53, D-86). Imported
 * by `mobile/index.ts` before the router, so the task exists when Android relaunches the JS
 * runtime in the background without mounting any screen. The store opens on the first wake-up
 * and is the same connection P-08 uses (`recordingStoreInstance.ts`).
 */

/**
 * Receives what each wake-up of the task did. Intentionally empty for now: where the outcomes and
 * errors are recorded (a log file, the screen, the upload queue) is still to be decided and is
 * listed under "Pendiente" in #247. The batch itself never throws, so ignoring an outcome loses
 * the report, never a point already stored.
 */
function ignoreOutcome(outcome: RecordingTaskOutcome): void {
  void outcome;
}

registerRecordingTask({
  openStore: getRecordingStore,
  onOutcome: ignoreOutcome,
  runtime: APP_RUNTIME,
  isAppActive: () => AppState.currentState === 'active',
  recoveryMaxGapS: RECOVERY_MAX_GAP_S,
  speakCue: speakVoiceCue,
});

// The app's first `active` in this runtime, once (D-93): the cold start rule decides about a run
// the task already took on away from the screen, and then the foreground service of an unfinished
// run comes back (Diana, #247, 29/12). Here and not in a screen, because this module loads in
// every runtime and the app may open on «Mapa». The store only opens if a run waits for the cold
// start rule or the location task is registered.
watchFirstActive(AppState, () => {
  void handleFirstActive({
    runtime: APP_RUNTIME,
    openStore: getRecordingStore,
    location: recordingLocationService,
    isAppActive: () => AppState.currentState === 'active',
    now: Date.now(),
    maxDelayS: RECOVERY_COLD_START_MAX_S,
  });
});
