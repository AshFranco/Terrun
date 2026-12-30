import { AppState } from 'react-native';

import { getRecordingStore } from '@/storage/recordingStoreInstance';

import { resolveColdStart, watchFirstActive } from './coldStart';
import { registerRecordingTask, type RecordingTaskOutcome } from './recordingTask';
import { RECOVERY_COLD_START_MAX_S, RECOVERY_MAX_GAP_S } from './recoveryFallback';
import { APP_RUNTIME } from './runtimeOrigin';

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
});

// Cold start rule of D-93: the app's first `active` in this runtime decides, once, about a run
// the task already took on away from the screen. Here and not in a screen, because the app opens
// on «Mapa» and this module loads in every runtime. The store only opens if a run waits for it.
watchFirstActive(AppState, () => {
  resolveColdStart({
    runtime: APP_RUNTIME,
    openStore: getRecordingStore,
    now: Date.now(),
    maxDelayS: RECOVERY_COLD_START_MAX_S,
  });
});
