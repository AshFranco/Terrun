import type { RecordingStore } from '@/storage/recordingStore';

import { resolveColdStart } from './coldStart';
import type { RecordingLocationService } from './recordingActions';
import type { RuntimeOrigin } from './runtimeOrigin';

export type FirstActiveDependencies = {
  runtime: RuntimeOrigin;
  /** Opened only when the location task is registered. */
  openStore: () => RecordingStore;
  location: Pick<RecordingLocationService, 'start' | 'isRunning'>;
  isAppActive: () => boolean;
  /** When the app reached `active` for the first time in this runtime. */
  now: number;
  /** `RECOVERY_COLD_START_MAX_S`. */
  maxDelayS: number;
  /** `RECOVERY_MAX_GAP_S`. */
  maxGapS: number;
};

/**
 * What the app does at its first `active` in a runtime (D-93, CTZ-33), once: first the cold start
 * rule (`resolveColdStart`), then the foreground service of an unfinished run (Diana, #247,
 * 29/12: it comes back when the app opens), whatever screen the app opens on. The service starts
 * after the cold start rule, so it reads the run as that rule left it. It never rejects.
 */
export async function handleFirstActive(dependencies: FirstActiveDependencies): Promise<void> {
  const { runtime, openStore, now, maxDelayS, maxGapS } = dependencies;
  if (runtime.firstActiveAt !== null) {
    return;
  }
  resolveColdStart({ runtime, openStore, now, maxDelayS, maxGapS });
  await restartForegroundServiceOnOpen(dependencies);
}

/**
 * Starts the location updates again if the task is registered and a run is unfinished, which
 * brings back the foreground service: after a forced stop Android restores the task in the
 * background, where the service cannot start (expo-location's `maybeStartForegroundService`).
 *
 * `hasStartedLocationUpdatesAsync` (`isRunning`) is not used to skip the call: it only says that
 * the task is registered (`taskHasConsumerOfClass`), not that the service runs, and a restored
 * task is registered without one. Calling `start` again is safe: expo-task-manager updates the
 * options of the task already registered, and the service only starts if it is missing, so P-08
 * calling it too (`recoverRun`, `restartForegroundService`) does not add a second one.
 */
async function restartForegroundServiceOnOpen(
  dependencies: FirstActiveDependencies,
): Promise<void> {
  try {
    if (!dependencies.isAppActive() || !(await dependencies.location.isRunning())) {
      return;
    }
    // Any runner's run, as the location task reads it: the session may not be hydrated yet.
    if (!dependencies.openStore().findUnfinished(null)) {
      return;
    }
    await dependencies.location.start();
  } catch {
    // The task keeps its updates as they were; P-08 and the next resume try again.
  }
}
