import {
  getAppVersion,
  getDefaultDeviceLabel,
  uploadActivity,
  type ActivityType,
  type ActivityUploadResponse,
  type CreateActivityRequest,
} from '@/api';
import { sessionStore } from '@/state';

import {
  UPLOAD_REQUEST_TIMEOUT_MS,
  UploadTimeoutError,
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

/** P-08 does not ask for the type: a run is uploaded as `run`, and P-12 can change it later. */
export const DEFAULT_ACTIVITY_TYPE: ActivityType = 'run';

export type ActivityUploadQueueDeps = {
  uploadStore: UploadQueueStore;
  recordingStore: UploadRecordingSource;
  uploadFn?: (
    payload: CreateActivityRequest,
    signal?: AbortSignal,
  ) => Promise<ActivityUploadResponse>;
  /**
   * Returns the currently authenticated user id, checked synchronously right before every network
   * POST (`D-86`) so an account switch mid-queue can never upload User A's run under User B's JWT.
   * Defaults to `sessionStore.getState()`.
   */
  getActiveUserId?: () => string | null;
  /** Per-request timeout (ms) before aborting a hung upload; defaults to 90 s. */
  requestTimeoutMs?: number;
  now?: () => number;
  defaultDevice?: () => string;
  defaultAppVersion?: () => string;
  onUploaded?: (event: UploadedActivityEvent) => void;
};

export type ActivityUploadQueue = {
  /**
   * Entry point called by `CTZ-33` (`P-08`) right after saving a session as `finished`.
   * Persists the row in `recording_upload` first (safe offline / crash), then tries an immediate
   * upload if the same account is still signed in so online runs can navigate directly to `P-09`.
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

  /**
   * Earliest `nextAttemptAt` among healthy `'queued'` runs for `userId`, excluding runs flagged as
   * `unreadable` in this session so a damaged recording never starves retries for healthy runs.
   */
  getNextAttemptAtForUser(userId: string): number | null;

  /** Subscribes to any queue state change (enqueue, attempt, retry, upload, discard). */
  subscribe(listener: () => void): () => void;
};

function readActiveSessionUserId(): string | null {
  const state = sessionStore.getState();
  return state.status === 'authenticated' ? (state.user?.id ?? null) : null;
}

async function uploadWithTimeout(
  payload: CreateActivityRequest,
  uploadFn: (
    payload: CreateActivityRequest,
    signal?: AbortSignal,
  ) => Promise<ActivityUploadResponse>,
  timeoutMs: number,
): Promise<ActivityUploadResponse> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timer = null;
      controller.abort();
      reject(new UploadTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  const requestPromise = Promise.resolve().then(() => uploadFn(payload, controller.signal));
  // Avoid unhandled rejection if the underlying request rejects after timeout already settled.
  requestPromise.catch(() => undefined);

  try {
    return await Promise.race([requestPromise, timeoutPromise]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }
}

/**
 * Serial, crash-resilient, user-scoped activity upload queue (`CTZ-34 2/2`, `RF-16`, `LLD §5.1`,
 * `D-68`, `D-86`).
 */
export function createActivityUploadQueue(deps: ActivityUploadQueueDeps): ActivityUploadQueue {
  const {
    uploadStore,
    recordingStore,
    uploadFn = (payload, signal) => uploadActivity(payload, undefined, signal),
    getActiveUserId = readActiveSessionUserId,
    requestTimeoutMs = UPLOAD_REQUEST_TIMEOUT_MS,
    now = () => Date.now(),
    defaultDevice = getDefaultDeviceLabel,
    defaultAppVersion = getAppVersion,
    onUploaded,
  } = deps;

  const listeners = new Set<() => void>();
  // Tracks clientIds whose local recording threw `RecordingDatabaseError` during this app session
  // so `getNextAttemptAtForUser` and automatic flushes skip them without mutating SQLite (D-86).
  const unreadableClientIds = new Set<string>();
  let recoveredInterrupted = false;
  let activeWork: Promise<void> = Promise.resolve();

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function isSessionActiveFor(userId: string): boolean {
    return Boolean(userId) && getActiveUserId() === userId;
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
    // Defense in depth (D-86): verify live session ownership before touching disk or network.
    if (!isSessionActiveFor(activeUserId) || entry.userId !== activeUserId) {
      return { outcome: 'skipped', clientId: entry.clientId };
    }

    let recording;
    let points;
    try {
      recording = recordingStore.get(entry.clientId);
      if (!recording) {
        // Orphan queue row whose recording was already deleted: clean up queue row only.
        uploadStore.remove(entry.clientId);
        unreadableClientIds.delete(entry.clientId);
        notify();
        return { outcome: 'skipped', clientId: entry.clientId };
      }
      if (recording.userId !== activeUserId) {
        return { outcome: 'skipped', clientId: entry.clientId };
      }
      points = recordingStore.listPoints(entry.clientId);
    } catch (error) {
      if (isRecordingDatabaseError(error)) {
        // D-86: never touch or delete a damaged recording; exclude it from future auto-timers
        // so healthy queued runs keep retrying on schedule.
        unreadableClientIds.add(entry.clientId);
        notify();
        return { outcome: 'unreadable', clientId: entry.clientId };
      }

      // Transient general SQLite error (e.g. SQLITE_BUSY / disk I/O): persist backoff so the queue
      // does not spin at 0 ms. If `uploadStore` itself also throws, let it reject so the lifecycle
      // hook catches it and applies its own failure backoff.
      const attemptTime = now();
      const nextAttempts = entry.attempts + 1;
      const nextAttemptAt = computeNextRetryAt(nextAttempts, attemptTime);
      uploadStore.markRetryQueued(entry.clientId, {
        attempts: nextAttempts,
        nextAttemptAt,
        errorCode: 'INTERNAL_ERROR',
        errorMessage: '',
        now: attemptTime,
      });
      notify();
      return {
        outcome: 'queued',
        clientId: entry.clientId,
        nextAttemptAt,
      };
    }

    // Re-check live session synchronously right before claiming and building payload.
    if (!isSessionActiveFor(activeUserId)) {
      return { outcome: 'skipped', clientId: entry.clientId };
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

    // Final synchronous guard right before issuing the HTTP request: guarantees `apiClient`
    // cannot read another account's access token if a listener switched sessions during `notify()`.
    if (!isSessionActiveFor(activeUserId)) {
      const attemptTime = now();
      uploadStore.markAuthPaused(entry.clientId, {
        nextAttemptAt: entry.nextAttemptAt,
        errorCode: 'INVALID_TOKEN',
        errorMessage: '',
        now: attemptTime,
      });
      notify();
      return {
        outcome: 'queued',
        clientId: entry.clientId,
        nextAttemptAt: entry.nextAttemptAt,
        pausedForAuth: true,
      };
    }

    try {
      const response = await uploadWithTimeout(payload, uploadFn, requestTimeoutMs);
      // Remove recording (cascades points + upload row in SQLite) and ensure upload row is gone.
      recordingStore.remove(entry.clientId);
      uploadStore.remove(entry.clientId);
      unreadableClientIds.delete(entry.clientId);
      notify();

      const event: UploadedActivityEvent = {
        clientId: entry.clientId,
        activityId: response.id,
        activityStatus: response.status,
      };
      // Only emit foreground cache invalidation if the same account is still signed in.
      if (isSessionActiveFor(activeUserId)) {
        onUploaded?.(event);
      }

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

  /**
   * Queues the runner's finished runs that never reached the queue, because the app died between
   * saving `finished` and `enqueueFinishedRecording`. A damaged database is left untouched (D-86).
   */
  function enqueueMissingFinished(userId: string): void {
    try {
      const queued = uploadStore.enqueueMissingFinished(
        {
          userId,
          activityType: DEFAULT_ACTIVITY_TYPE,
          device: defaultDevice(),
          appVersion: defaultAppVersion(),
        },
        now(),
      );
      if (queued > 0) {
        notify();
      }
    } catch (error) {
      if (!isRecordingDatabaseError(error)) {
        throw error;
      }
    }
  }

  async function drainDueEntries(userId: string): Promise<UploadAttemptOutcome[]> {
    ensureRecovered();
    if (!isSessionActiveFor(userId)) {
      return [];
    }
    enqueueMissingFinished(userId);

    const outcomes: UploadAttemptOutcome[] = [];
    const processedInPass = new Set<string>();

    for (;;) {
      // Stop immediately if the user signed out or switched accounts while the previous run uploaded.
      if (!isSessionActiveFor(userId)) {
        break;
      }

      let dueEntries: UploadQueueEntry[];
      try {
        const currentTime = now();
        dueEntries = uploadStore
          .listForUser(userId)
          .filter(
            (entry) =>
              entry.status === 'queued' &&
              entry.nextAttemptAt <= currentTime &&
              !processedInPass.has(entry.clientId) &&
              !unreadableClientIds.has(entry.clientId),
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

      if (outcome.outcome === 'queued' || !isSessionActiveFor(userId)) {
        // Offline, rate-limited, server down, auth expired, or account switched: stop this pass.
        break;
      }
    }

    return outcomes;
  }

  return {
    enqueueFinishedRecording(input) {
      ensureRecovered();
      const timestamp = now();
      const enqueued = uploadStore.enqueue(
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
      unreadableClientIds.delete(input.clientId);
      notify();

      return runSerialized(async () => {
        // Check active account right before uploading: if another account signed in meanwhile,
        // keep the row safely queued for `input.userId` without touching the network (D-86).
        if (!isSessionActiveFor(input.userId)) {
          return {
            outcome: 'queued',
            clientId: input.clientId,
            nextAttemptAt: enqueued.nextAttemptAt,
            pausedForAuth: true,
          };
        }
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
      if (!isSessionActiveFor(userId)) {
        return Promise.resolve([]);
      }
      // Manual retry gives unreadable runs a fresh check while still leaving them untouched if damaged.
      unreadableClientIds.clear();
      const updated = uploadStore.requeueAllForUserNow(userId, now());
      if (updated > 0) {
        notify();
      }
      return runSerialized(() => drainDueEntries(userId));
    },

    discardFailedForUser(clientId, userId) {
      if (!isSessionActiveFor(userId)) {
        return false;
      }
      const entry = uploadStore.get(clientId);
      if (!entry || entry.userId !== userId || entry.status !== 'failed') {
        return false;
      }
      recordingStore.remove(clientId);
      uploadStore.remove(clientId);
      unreadableClientIds.delete(clientId);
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
        let earliest: number | null = null;
        for (const entry of uploadStore.listForUser(userId)) {
          if (entry.status !== 'queued' || unreadableClientIds.has(entry.clientId)) {
            continue;
          }
          if (earliest === null || entry.nextAttemptAt < earliest) {
            earliest = entry.nextAttemptAt;
          }
        }
        return earliest;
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
