import type { UploadSqlDriver } from './uploadTypes';

/**
 * Migration v2 for `terrun-recording.db` (`CTZ-34`, `D-68`, `D-86`).
 *
 * Designed to append directly after `CTZ-33`'s `V1` migration in `RECORDING_MIGRATIONS`:
 * - Foreign key `REFERENCES recording (client_id) ON DELETE CASCADE` ensures deleting a finished
 *   recording after a successful upload removes its queue row and points atomically.
 * - `user_id` scopes every query to the currently signed-in account (`D-86`).
 */
export const UPLOAD_QUEUE_MIGRATION_V2 = `
CREATE TABLE recording_upload (
  client_id       TEXT    NOT NULL PRIMARY KEY REFERENCES recording (client_id) ON DELETE CASCADE,
  user_id         TEXT    NOT NULL CHECK (user_id <> ''),
  activity_type   TEXT    NOT NULL CHECK (activity_type IN ('run', 'jog', 'walk')),
  shoe_id         TEXT,
  device          TEXT,
  app_version     TEXT,
  status          TEXT    NOT NULL CHECK (status IN ('queued', 'uploading', 'failed')),
  attempts        INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at INTEGER NOT NULL,
  last_error_code TEXT,
  last_error_msg  TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX recording_upload_user_due ON recording_upload (user_id, status, next_attempt_at);
`;

/**
 * Runs `work` inside one immediate write transaction, rolling back if anything throws.
 * Mirrors `inTransaction` in `CTZ-33` (`sqlDriver.ts`).
 */
export function inUploadTransaction<T>(driver: UploadSqlDriver, work: () => T): T {
  driver.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    driver.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      driver.exec('ROLLBACK');
    } catch {
      // Preserve the original failure if SQLite already rolled back.
    }
    throw error;
  }
}
