import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { t } from '@/i18n';
import type { RecordingStore } from '@/storage/recordingStore';

import { processLocationBatch, type LocationBatchResult } from './locationBatch';
import type { LocationFix } from './recordingSession';
import type { RuntimeOrigin } from './runtimeOrigin';
import { dueVoiceCue, type VoiceCue } from './voiceCues';

/**
 * Background location task of the tracker (CTZ-33, LLD §5.1, D-53). Android runs it in a
 * foreground service with the "while in use" permission; it keeps running with the screen locked
 * and may wake the JS runtime without any screen, so it reads and writes only the SQLite store.
 */
export const RECORDING_TASK = 'terrun-recording';

/**
 * Options for `Location.startLocationUpdatesAsync`: best accuracy, every 2 s or 5 m (LLD §5.1, the
 * values tested on a real phone in CTZ-20). The notification text is fixed: expo-location 19 can
 * only change it with the app in the foreground, so live figures stay on P-08.
 */
export function buildRecordingLocationOptions(): Location.LocationTaskOptions {
  return {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 2000,
    distanceInterval: 5,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.Fitness,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: t('recording.notification.title'),
      notificationBody: t('recording.notification.body'),
      killServiceOnDestroy: false,
    },
  };
}

/** Unknown accuracy and speed arrive as null or negative; the API rejects negatives (LLD §3.3). */
function knownOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && value >= 0 ? value : null;
}

export function toLocationFix(location: Location.LocationObject): LocationFix {
  return {
    recordedAt: location.timestamp,
    lat: location.coords.latitude,
    lon: location.coords.longitude,
    altitudeM: location.coords.altitude ?? null,
    accuracyM: knownOrNull(location.coords.accuracy),
    speedMps: knownOrNull(location.coords.speed),
  };
}

type LocationTaskData = { locations?: Location.LocationObject[] };

/** What one wake-up of the task did, for the caller to record. */
export type RecordingTaskOutcome =
  | { kind: 'task_error'; message: string }
  | { kind: 'no_unfinished_run' }
  | { kind: 'store_unavailable'; error: unknown }
  | { kind: 'batch'; clientId: string; result: LocationBatchResult };

export type RecordingTaskDependencies = {
  /** Opens the store; called once, on the first wake-up, and kept for the next ones. */
  openStore: () => RecordingStore;
  /** Receives every wake-up; it must not throw. */
  onOutcome: (outcome: RecordingTaskOutcome) => void;
  /** The runtime the task runs in, shared with P-08 (`runtimeOrigin.ts`). */
  runtime: RuntimeOrigin;
  /** Whether the app is on screen; the first write of a runtime depends on it (D-93). */
  isAppActive: () => boolean;
  /** Longest gap, in seconds, that stays in the same segment after a dead runtime (D-93). */
  recoveryMaxGapS: number;
  /** Says a voice cue (CTZ-78). A failure loses the cue, never a point. */
  speakCue?: (cue: VoiceCue) => void;
  now?: () => number;
};

/** The task body, apart from `TaskManager` so it can be tested without it. */
export function createRecordingTaskHandler(
  dependencies: RecordingTaskDependencies,
): (body: { data: unknown; error: { message: string } | null }) => void {
  let store: RecordingStore | null = null;

  return ({ data, error }) => {
    if (error) {
      dependencies.onOutcome({ kind: 'task_error', message: error.message });
      return;
    }
    const locations = (data as LocationTaskData | null)?.locations ?? [];
    if (locations.length === 0) {
      return;
    }
    let run;
    try {
      store ??= dependencies.openStore();
      // Whoever started it: the run in progress keeps its own `userId`.
      run = store.findUnfinished(null);
    } catch (storeError) {
      dependencies.onOutcome({ kind: 'store_unavailable', error: storeError });
      return;
    }
    if (!run) {
      dependencies.onOutcome({ kind: 'no_unfinished_run' });
      return;
    }
    const result = processLocationBatch(
      store,
      run.clientId,
      locations.map(toLocationFix),
      dependencies.now,
      {
        runtime: dependencies.runtime,
        isAppActive: dependencies.isAppActive,
        maxGapS: dependencies.recoveryMaxGapS,
      },
    );
    dependencies.onOutcome({ kind: 'batch', clientId: run.clientId, result });
    if (dependencies.speakCue && result.stored > 0) {
      try {
        const cue = dueVoiceCue(run, store);
        if (cue) {
          dependencies.speakCue(cue);
        }
      } catch {
        // The points are already stored; the run goes on without this cue.
      }
    }
  };
}

/**
 * Defines the task. It must run in the global scope of the bundle, before the router, so the task
 * exists when Android relaunches the JS runtime in the background (`mobile/index.ts`, D-53).
 */
export function registerRecordingTask(dependencies: RecordingTaskDependencies): void {
  const handler = createRecordingTaskHandler(dependencies);
  TaskManager.defineTask<LocationTaskData>(RECORDING_TASK, async ({ data, error }) => {
    handler({ data, error });
  });
}
