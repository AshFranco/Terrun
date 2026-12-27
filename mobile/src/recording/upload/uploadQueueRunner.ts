import {
  getAppVersion,
  getDefaultDeviceLabel,
  uploadActivity,
  type ActivityUploadResponse,
  type CreateActivityRequest,
} from '@/api';

import {
  buildCreateActivityRequest,
  classifyUploadError,
  computeNextRetryAt,
} from './uploadPolicy';
import type { UploadQueueStore } from './uploadQueueStore';
import {
  isRecordingDatabaseError,
  type EnqueueRecordingInput,
  type UploadAttemptOutcome,
  type UploadedActivityEvent,
  type UploadQueueEntry,
  type UploadRecordingSource,
} from './uploadTypes';

export type ActivityUploadQueueDeps = {
  uploadStore: UploadQueueStore;
  recordingStore: UploadRecordingSource;
  uploadFn?: (payload: CreateActivityRequest) => Promise<ActivityUploadResponse>;
  now?: () => number;
  defaultDevice?: () => string;
  defaultAppVersion?: () => string;
  onUploaded?: (event: UploadedActivityEvent) => void;
};

export type ActivityUploadQueue = {
  /**
   * Entry point called by `CTZ-33` (`P-08`) right after saving a session as `finished`.
   * Persists the row in `recording_upload` first (safe offline / crash), then tries an immediate
   * upload so online runs can navigate directly to `P-09` (`/activity/[id]/summary`).
   */
  enqueueFinishedRecording(input: EnqueueRecordingInput): Promise<UploadAttemptOutcome>;

  /** Drains all due queued uploads for `userId`, strictly one at a time (`D-34`). */
  flushForUser(userId: string): Promise<UploadAttemptOutcome[]>;

  /** Resets backoff timers for `userId`'s queued runs and flushes immediately. */
  retryNowForUser(userId: string): Promise<UploadAttemptOutcome[]>;

  /** Explicitly discards a permanently failed run owned by `userId` (never deletes another user's). */
  discardFailedForUser(clientId: string, userId: string): boolean;

  /** Lists pending/uploading/failed entries belonging strictly to `userId`. */
  listForUser(userId: string): UploadQueueEntry[];

  /** Earliest `nextAttemptAt` among `'queued'` runs for `userId`, or `null`. */
  getNextAttemptAtForUser(userId: string): number | null;

  /** Subscribes to any queue state change (enqueue, attempt, retry, upload, discard). */
  subscribe(listener: () => void): () => void;
};

/**
 * Serial, crash-resilient, user-scoped activity upload queue (`CTZ-34 2/2`, `RF-16`, `LLD §5.1`,
 * `D-68`, `D-86`).
 */
export function createActivityUploadQueue(deps: ActivityUploadQueueDeps): ActivityUploadQueue {
  const {
    uploadStore,
    recordingStore,
    uploadFn = (payload) => uploadActivity(payload),
    now = () => Date.now(),
    defaultDevice = getDefaultDeviceLabel,
    defaultAppVersion = getAppVersion,
    onUploaded,
  } = deps;

  const listeners = new Set<() => void>();
  let recoveredInterrupted = false;
  let activeWork: Promise<void> = Promise.resolve();

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function ensureRecovered(): void {
    if (recoveredInterrupted) {
      return;
    }
    recoveredInterrupted = true;
    try {
      const recovered = uploadStore.recoverInterruptedUploads(now());
      if (recovered > 0) {
        notify();
      }
    } catch (error) {
      if (isRecordingDatabaseError(error)) {
        // Newer schema or damaged DB: never mutate anything (D-86).
        return;
      }
      throw error;
    }
  }

  /** Serializes all network upload work (`D-34`: one upload at a time per runner). */
  function runSerialized<T>(work: () => Promise<T>): Promise<T> {
    const next = activeWork.then(work, work);
    activeWork = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function processSingleEntry(
    entry: UploadQueueEntry,
    activeUserId: string,
  ): Promise<UploadAttemptOutcome> {
    // Defense in depth (D-86): never upload another account's run under the active token.
    if (!activeUserId || entry.userId !== activeUserId) {
      return { outcome: 'skipped', clientId: entry.clientId };
    }

    let recording;
    let points;
    try {
      recording = recordingStore.get(entry.clientId);
      if (!recording) {
        // Orphan queue row whose recording was already deleted: clean up queue row only.
        uploadStore.remove(entry.clientId);
        notify();
        return { outcome: 'skipped', clientId: entry.clientId };
      }
      if (recording.userId !== activeUserId) {
        return { outcome: 'skipped', clientId: entry.clientId };
      }
      points = recordingStore.listPoints(entry.clientId);
    } catch (error) {
      if (isRecordingDatabaseError(error)) {
        // D-86: never touch or delete a damaged recording so the runner does not lose data.
        return { outcome: 'unreadable', clientId: entry.clientId };
      }
      throw error;
    }

    const claimed = uploadStore.markUploading(entry.clientId, now());
    if (!claimed) {
      return { outcome: 'skipped', clientId: entry.clientId };
    }
    notify();

    let payload: CreateActivityRequest;
    try {
      payload = buildCreateActivityRequest({
        recording,
        points,
        activityType: entry.activityType,
        shoeId: entry.shoeId,
        device: entry.device,
        appVersion: entry.appVersion,
      });
    } catch (error) {
      const classified = classifyUploadError(error);
      uploadStore.markFailed(entry.clientId, {
        errorCode: classified.code,
        errorMessage: classified.message,
        now: now(),
      });
      notify();
      return {
        outcome: 'failed',
        clientId: entry.clientId,
        errorCode: classified.code,
        errorMessage: classified.message,
      };
    }

    try {
      const response = await uploadFn(payload);
      // Remove recording (cascades points + upload row in SQLite) and ensure upload row is gone.
      recordingStore.remove(entry.clientId);
      uploadStore.remove(entry.clientId);
      notify();

      const event: UploadedActivityEvent = {
        clientId: entry.clientId,
        activityId: response.id,
        activityStatus: response.status,
      };
      onUploaded?.(event);

      return {
        outcome: 'uploaded',
        clientId: entry.clientId,
        activityId: response.id,
        activityStatus: response.status,
      };
    } catch (error) {
      const attemptTime = now();
      const classified = classifyUploadError(error);

      if (classified.kind === 'auth_required') {
        // Keep the run safely on disk without inflating retry attempts; resumes after re-login.
        const nextAttemptAt = computeNextRetryAt(1, attemptTime);
        uploadStore.markAuthPaused(entry.clientId, {
          nextAttemptAt,
          errorCode: classified.code,
          errorMessage: classified.message,
          now: attemptTime,
        });
        notify();
        return {
          outcome: 'queued',
          clientId: entry.clientId,
          nextAttemptAt,
          pausedForAuth: true,
        };
      }

      if (classified.kind === 'retryable') {
        const nextAttempts = entry.attempts + 1;
        const nextAttemptAt = computeNextRetryAt(
          nextAttempts,
          attemptTime,
          classified.retryAfterSeconds,
        );
        uploadStore.markRetryQueued(entry.clientId, {
          attempts: nextAttempts,
          nextAttemptAt,
          errorCode: classified.code,
          errorMessage: classified.message,
          now: attemptTime,
        });
        notify();
        return {
          outcome: 'queued',
          clientId: entry.clientId,
          nextAttemptAt,
        };
      }

      uploadStore.markFailed(entry.clientId, {
        errorCode: classified.code,
        errorMessage: classified.message,
        now: attemptTime,
      });
      notify();
      return {
        outcome: 'failed',
        clientId: entry.clientId,
        errorCode: classified.code,
        errorMessage: classified.message,
      };
    }
  }

  async function drainDueEntries(userId: string): Promise<UploadAttemptOutcome[]> {
    ensureRecovered();
    if (!userId) {
      return [];
    }

    const outcomes: UploadAttemptOutcome[] = [];
    const processedInPass = new Set<string>();

    for (;;) {
      let dueEntries: UploadQueueEntry[];
      try {
        const currentTime = now();
        dueEntries = uploadStore
          .listForUser(userId)
          .filter(
            (entry) =>
              entry.status === 'queued' &&
              entry.nextAttemptAt <= currentTime &&
              !processedInPass.has(entry.clientId),
          )
          .sort(
            (a, b) =>
              a.nextAttemptAt - b.nextAttemptAt ||
              a.createdAt - b.createdAt ||
              a.clientId.localeCompare(b.clientId),
          );
      } catch (error) {
        if (isRecordingDatabaseError(error)) {
          break;
        }
        throw error;
      }

      const nextEntry = dueEntries[0];
      if (!nextEntry) {
        break;
      }

      processedInPass.add(nextEntry.clientId);
      const outcome = await processSingleEntry(nextEntry, userId);
      outcomes.push(outcome);

      if (outcome.outcome === 'queued') {
        // Offline, rate-limited, server down, or auth expired: stop hammering other queued runs.
        break;
      }
    }

    return outcomes;
  }

  return {
    enqueueFinishedRecording(input) {
      ensureRecovered();
      const timestamp = now();
      uploadStore.enqueue(
        {
          clientId: input.clientId,
          userId: input.userId,
          activityType: input.activityType,
          shoeId: input.shoeId ?? null,
          device: input.device ?? defaultDevice(),
          appVersion: input.appVersion ?? defaultAppVersion(),
        },
        timestamp,
      );
      notify();

      return runSerialized(async () => {
        const current = uploadStore.get(input.clientId);
        if (!current) {
          return { outcome: 'skipped', clientId: input.clientId };
        }
        return processSingleEntry(current, input.userId);
      });
    },

    flushForUser(userId) {
      return runSerialized(() => drainDueEntries(userId));
    },

    retryNowForUser(userId) {
      ensureRecovered();
      if (!userId) {
        return Promise.resolve([]);
      }
      const updated = uploadStore.requeueAllForUserNow(userId, now());
      if (updated > 0) {
        notify();
      }
      return runSerialized(() => drainDueEntries(userId));
    },

    discardFailedForUser(clientId, userId) {
      if (!userId) {
        return false;
      }
      const entry = uploadStore.get(clientId);
      if (!entry || entry.userId !== userId || entry.status !== 'failed') {
        return false;
      }
      recordingStore.remove(clientId);
      uploadStore.remove(clientId);
      notify();
      return true;
    },

    listForUser(userId) {
      if (!userId) {
        return [];
      }
      try {
        return uploadStore.listForUser(userId);
      } catch (error) {
        if (isRecordingDatabaseError(error)) {
          return [];
        }
        throw error;
      }
    },

    getNextAttemptAtForUser(userId) {
      if (!userId) {
        return null;
      }
      try {
        return uploadStore.findNextAttemptAtForUser(userId);
      } catch (error) {
        if (isRecordingDatabaseError(error)) {
          return null;
        }
        throw error;
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
