import type { ActivityType } from '@/api';

import { inUploadTransaction } from './uploadSchema';
import type {
  EnqueueRecordingInput,
  UploadQueueEntry,
  UploadSqlDriver,
  UploadStatus,
} from './uploadTypes';

export type MarkRetryQueuedParams = {
  attempts: number;
  nextAttemptAt: number;
  errorCode: string;
  errorMessage: string;
  now: number;
};

export type MarkAuthPausedParams = {
  nextAttemptAt: number;
  errorCode: string;
  errorMessage: string;
  now: number;
};

export type MarkFailedParams = {
  errorCode: string;
  errorMessage: string;
  now: number;
};

/**
 * Persistence contract for `recording_upload` (`CTZ-34`, `D-68`, `D-86`).
 * Both `createSqliteUploadQueueStore` (real SQL on expo-sqlite / `node:sqlite`) and
 * `createMemoryUploadQueueStore` (unit tests) satisfy this exact interface.
 */
export type UploadQueueStore = {
  /** Idempotently queues a finished recording for its owner; returns the stored row. */
  enqueue(input: EnqueueRecordingInput, now: number): UploadQueueEntry;

  /**
   * Queues every finished recording of `defaults.userId` that has no queue row, and returns how
   * many it queued: the runs whose app died between saving `finished` and `enqueue` (CTZ-34).
   */
  enqueueMissingFinished(defaults: Omit<EnqueueRecordingInput, 'clientId'>, now: number): number;

  get(clientId: string): UploadQueueEntry | null;

  /** All queued/uploading/failed entries belonging exclusively to `userId`, oldest first. */
  listForUser(userId: string): UploadQueueEntry[];

  /** Oldest `'queued'` entry belonging to `userId` whose `nextAttemptAt <= now`. */
  findNextDueForUser(userId: string, now: number): UploadQueueEntry | null;

  /** Earliest `nextAttemptAt` among `'queued'` entries for `userId`, or `null` if none. */
  findNextAttemptAtForUser(userId: string): number | null;

  /** Atomically transitions `'queued'` -> `'uploading'`. Returns `false` if already claimed. */
  markUploading(clientId: string, now: number): boolean;

  /** Returns an entry to `'queued'` with incremented `attempts` and backoff `nextAttemptAt`. */
  markRetryQueued(clientId: string, params: MarkRetryQueuedParams): void;

  /** Returns an entry to `'queued'` after an auth pause without inflating `attempts`. */
  markAuthPaused(clientId: string, params: MarkAuthPausedParams): void;

  /** Marks an entry as permanently `'failed'` so it stops auto-retrying until user action. */
  markFailed(clientId: string, params: MarkFailedParams): void;

  /** Resets `nextAttemptAt = now` for all `'queued'` entries owned by `userId`. */
  requeueAllForUserNow(userId: string, now: number): number;

  /** Resets any `'uploading'` entries left behind by a crash/kill back to `'queued'`. */
  recoverInterruptedUploads(now: number): number;

  /** Removes a queue row (no-op if already removed via `ON DELETE CASCADE`). */
  remove(clientId: string): void;
};

type UploadRow = {
  client_id: string;
  user_id: string;
  activity_type: string;
  shoe_id: string | null;
  device: string | null;
  app_version: string | null;
  status: string;
  attempts: number;
  next_attempt_at: number;
  last_error_code: string | null;
  last_error_msg: string | null;
  created_at: number;
  updated_at: number;
};

const SELECT_COLUMNS = `
  client_id, user_id, activity_type, shoe_id, device, app_version,
  status, attempts, next_attempt_at, last_error_code, last_error_msg,
  created_at, updated_at
`;

function rowToEntry(row: UploadRow): UploadQueueEntry {
  return {
    clientId: row.client_id,
    userId: row.user_id,
    activityType: row.activity_type as ActivityType,
    shoeId: row.shoe_id,
    device: row.device,
    appVersion: row.app_version,
    status: row.status as UploadStatus,
    attempts: row.attempts,
    nextAttemptAt: row.next_attempt_at,
    lastErrorCode: row.last_error_code,
    lastErrorMessage: row.last_error_msg,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Inserts a new `'queued'` row, due now. */
function insertQueued(driver: UploadSqlDriver, input: EnqueueRecordingInput, now: number): void {
  driver.run(
    `INSERT INTO recording_upload (
      client_id, user_id, activity_type, shoe_id, device, app_version,
      status, attempts, next_attempt_at, last_error_code, last_error_msg,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, NULL, NULL, ?, ?)`,
    [
      input.clientId,
      input.userId,
      input.activityType,
      input.shoeId ?? null,
      input.device ?? null,
      input.appVersion ?? null,
      now,
      now,
      now,
    ],
  );
}

/**
 * SQLite-backed upload queue (`recording_upload`, migration v2).
 * Expects `UPLOAD_QUEUE_MIGRATION_V2` to have been applied to `driver`.
 */
export function createSqliteUploadQueueStore(driver: UploadSqlDriver): UploadQueueStore {
  return {
    enqueue(input, now) {
      return inUploadTransaction(driver, () => {
        const existing = driver.get<UploadRow>(
          `SELECT ${SELECT_COLUMNS} FROM recording_upload WHERE client_id = ?`,
          [input.clientId],
        );
        if (existing) {
          return rowToEntry(existing);
        }

        insertQueued(driver, input, now);

        const created = driver.get<UploadRow>(
          `SELECT ${SELECT_COLUMNS} FROM recording_upload WHERE client_id = ?`,
          [input.clientId],
        );
        if (!created) {
          throw new Error(`Failed to read back queued upload ${input.clientId}`);
        }
        return rowToEntry(created);
      });
    },

    enqueueMissingFinished(defaults, now) {
      if (!defaults.userId) {
        return 0;
      }
      return inUploadTransaction(driver, () => {
        const missing = driver.all<{ client_id: string }>(
          `SELECT r.client_id FROM recording r
           LEFT JOIN recording_upload u ON u.client_id = r.client_id
           WHERE r.user_id = ? AND r.state = 'finished' AND u.client_id IS NULL
           ORDER BY r.updated_at ASC, r.client_id ASC`,
          [defaults.userId],
        );
        for (const { client_id: clientId } of missing) {
          insertQueued(driver, { ...defaults, clientId }, now);
        }
        return missing.length;
      });
    },

    get(clientId) {
      const row = driver.get<UploadRow>(
        `SELECT ${SELECT_COLUMNS} FROM recording_upload WHERE client_id = ?`,
        [clientId],
      );
      return row ? rowToEntry(row) : null;
    },

    listForUser(userId) {
      if (!userId) {
        return [];
      }
      return driver
        .all<UploadRow>(
          `SELECT ${SELECT_COLUMNS} FROM recording_upload
           WHERE user_id = ?
           ORDER BY created_at ASC, client_id ASC`,
          [userId],
        )
        .map(rowToEntry);
    },

    findNextDueForUser(userId, now) {
      if (!userId) {
        return null;
      }
      const row = driver.get<UploadRow>(
        `SELECT ${SELECT_COLUMNS} FROM recording_upload
         WHERE user_id = ? AND status = 'queued' AND next_attempt_at <= ?
         ORDER BY next_attempt_at ASC, created_at ASC, client_id ASC
         LIMIT 1`,
        [userId, now],
      );
      return row ? rowToEntry(row) : null;
    },

    findNextAttemptAtForUser(userId) {
      if (!userId) {
        return null;
      }
      const row = driver.get<{ next_attempt_at: number | null }>(
        `SELECT MIN(next_attempt_at) AS next_attempt_at
         FROM recording_upload
         WHERE user_id = ? AND status = 'queued'`,
        [userId],
      );
      return typeof row?.next_attempt_at === 'number' ? row.next_attempt_at : null;
    },

    markUploading(clientId, now) {
      return inUploadTransaction(driver, () => {
        const current = driver.get<{ status: string }>(
          `SELECT status FROM recording_upload WHERE client_id = ?`,
          [clientId],
        );
        if (!current || current.status !== 'queued') {
          return false;
        }
        driver.run(
          `UPDATE recording_upload
           SET status = 'uploading', updated_at = ?
           WHERE client_id = ? AND status = 'queued'`,
          [now, clientId],
        );
        return true;
      });
    },

    markRetryQueued(clientId, params) {
      driver.run(
        `UPDATE recording_upload
         SET status = 'queued',
             attempts = ?,
             next_attempt_at = ?,
             last_error_code = ?,
             last_error_msg = ?,
             updated_at = ?
         WHERE client_id = ?`,
        [
          params.attempts,
          params.nextAttemptAt,
          params.errorCode,
          params.errorMessage,
          params.now,
          clientId,
        ],
      );
    },

    markAuthPaused(clientId, params) {
      driver.run(
        `UPDATE recording_upload
         SET status = 'queued',
             next_attempt_at = ?,
             last_error_code = ?,
             last_error_msg = ?,
             updated_at = ?
         WHERE client_id = ?`,
        [params.nextAttemptAt, params.errorCode, params.errorMessage, params.now, clientId],
      );
    },

    markFailed(clientId, params) {
      driver.run(
        `UPDATE recording_upload
         SET status = 'failed',
             last_error_code = ?,
             last_error_msg = ?,
             updated_at = ?
         WHERE client_id = ?`,
        [params.errorCode, params.errorMessage, params.now, clientId],
      );
    },

    requeueAllForUserNow(userId, now) {
      if (!userId) {
        return 0;
      }
      return inUploadTransaction(driver, () => {
        const row = driver.get<{ count: number }>(
          `SELECT COUNT(*) AS count FROM recording_upload WHERE user_id = ? AND status = 'queued'`,
          [userId],
        );
        const count = row?.count ?? 0;
        if (count > 0) {
          driver.run(
            `UPDATE recording_upload
             SET next_attempt_at = ?, updated_at = ?
             WHERE user_id = ? AND status = 'queued'`,
            [now, now, userId],
          );
        }
        return count;
      });
    },

    recoverInterruptedUploads(now) {
      return inUploadTransaction(driver, () => {
        const row = driver.get<{ count: number }>(
          `SELECT COUNT(*) AS count FROM recording_upload WHERE status = 'uploading'`,
        );
        const count = row?.count ?? 0;
        if (count > 0) {
          driver.run(
            `UPDATE recording_upload
             SET status = 'queued', next_attempt_at = ?, updated_at = ?
             WHERE status = 'uploading'`,
            [now, now],
          );
        }
        return count;
      });
    },

    remove(clientId) {
      driver.run(`DELETE FROM recording_upload WHERE client_id = ?`, [clientId]);
    },
  };
}

/**
 * In-memory `UploadQueueStore` for fast unit tests without SQLite setup. It has no `recording`
 * table, so a test that needs `enqueueMissingFinished` says which runs are finished.
 */
export function createMemoryUploadQueueStore(
  listFinishedClientIds: (userId: string) => readonly string[] = () => [],
): UploadQueueStore {
  const entries = new Map<string, UploadQueueEntry>();

  const clone = (entry: UploadQueueEntry): UploadQueueEntry => ({ ...entry });

  const store: UploadQueueStore = {
    enqueue(input, now) {
      const existing = entries.get(input.clientId);
      if (existing) {
        return clone(existing);
      }

      if (!input.userId) {
        throw new Error('userId cannot be empty');
      }

      const created: UploadQueueEntry = {
        clientId: input.clientId,
        userId: input.userId,
        activityType: input.activityType,
        shoeId: input.shoeId ?? null,
        device: input.device ?? null,
        appVersion: input.appVersion ?? null,
        status: 'queued',
        attempts: 0,
        nextAttemptAt: now,
        lastErrorCode: null,
        lastErrorMessage: null,
        createdAt: now,
        updatedAt: now,
      };
      entries.set(input.clientId, created);
      return clone(created);
    },

    enqueueMissingFinished(defaults, now) {
      const missing = listFinishedClientIds(defaults.userId).filter((id) => !entries.has(id));
      missing.forEach((clientId) => store.enqueue({ ...defaults, clientId }, now));
      return missing.length;
    },

    get(clientId) {
      const entry = entries.get(clientId);
      return entry ? clone(entry) : null;
    },

    listForUser(userId) {
      if (!userId) {
        return [];
      }
      return Array.from(entries.values())
        .filter((entry) => entry.userId === userId)
        .sort((a, b) => a.createdAt - b.createdAt || a.clientId.localeCompare(b.clientId))
        .map(clone);
    },

    findNextDueForUser(userId, now) {
      if (!userId) {
        return null;
      }
      const due = Array.from(entries.values())
        .filter(
          (entry) =>
            entry.userId === userId && entry.status === 'queued' && entry.nextAttemptAt <= now,
        )
        .sort(
          (a, b) =>
            a.nextAttemptAt - b.nextAttemptAt ||
            a.createdAt - b.createdAt ||
            a.clientId.localeCompare(b.clientId),
        );
      return due[0] ? clone(due[0]) : null;
    },

    findNextAttemptAtForUser(userId) {
      if (!userId) {
        return null;
      }
      let earliest: number | null = null;
      for (const entry of entries.values()) {
        if (entry.userId === userId && entry.status === 'queued') {
          if (earliest === null || entry.nextAttemptAt < earliest) {
            earliest = entry.nextAttemptAt;
          }
        }
      }
      return earliest;
    },

    markUploading(clientId, now) {
      const entry = entries.get(clientId);
      if (!entry || entry.status !== 'queued') {
        return false;
      }
      entry.status = 'uploading';
      entry.updatedAt = now;
      return true;
    },

    markRetryQueued(clientId, params) {
      const entry = entries.get(clientId);
      if (!entry) {
        return;
      }
      entry.status = 'queued';
      entry.attempts = params.attempts;
      entry.nextAttemptAt = params.nextAttemptAt;
      entry.lastErrorCode = params.errorCode;
      entry.lastErrorMessage = params.errorMessage;
      entry.updatedAt = params.now;
    },

    markAuthPaused(clientId, params) {
      const entry = entries.get(clientId);
      if (!entry) {
        return;
      }
      entry.status = 'queued';
      entry.nextAttemptAt = params.nextAttemptAt;
      entry.lastErrorCode = params.errorCode;
      entry.lastErrorMessage = params.errorMessage;
      entry.updatedAt = params.now;
    },

    markFailed(clientId, params) {
      const entry = entries.get(clientId);
      if (!entry) {
        return;
      }
      entry.status = 'failed';
      entry.lastErrorCode = params.errorCode;
      entry.lastErrorMessage = params.errorMessage;
      entry.updatedAt = params.now;
    },

    requeueAllForUserNow(userId, now) {
      if (!userId) {
        return 0;
      }
      let count = 0;
      for (const entry of entries.values()) {
        if (entry.userId === userId && entry.status === 'queued') {
          entry.nextAttemptAt = now;
          entry.updatedAt = now;
          count += 1;
        }
      }
      return count;
    },

    recoverInterruptedUploads(now) {
      let count = 0;
      for (const entry of entries.values()) {
        if (entry.status === 'uploading') {
          entry.status = 'queued';
          entry.nextAttemptAt = now;
          entry.updatedAt = now;
          count += 1;
        }
      }
      return count;
    },

    remove(clientId) {
      entries.delete(clientId);
    },
  };
  return store;
}
