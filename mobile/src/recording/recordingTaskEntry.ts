import { AppState } from 'react-native';

import { getRecordingStore } from '@/storage/recordingStoreInstance';

import { registerRecordingTask, type RecordingTaskOutcome } from './recordingTask';
import { RECOVERY_MAX_GAP_FALLBACK_S, RECOVERY_SERVICE_SURVIVES_RESTART } from './recoveryFallback';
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
  recoveryMaxGapS: RECOVERY_MAX_GAP_FALLBACK_S,
  recoveryServiceSurvivesRestart: RECOVERY_SERVICE_SURVIVES_RESTART,
});
