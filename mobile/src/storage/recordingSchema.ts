/**
 * Schema of the on-device recording database (CTZ-33, D-68) and its migrations. The schema
 * version lives in `PRAGMA user_version`; each migration runs once, in order, and all pending
 * migrations run in one transaction, so a failure leaves the previous schema untouched.
 *
 * A migration is never edited once released: changes go in a new entry at the end. v2 is
 * the table of the upload queue (CTZ-34).
 */
import { UPLOAD_QUEUE_MIGRATION_V2 } from '@/recording/upload/uploadSchema';

import { inTransaction, type SqlDriver } from './sqlDriver';

export class RecordingDatabaseError extends Error {
  constructor(
    message: string,
    readonly code: 'newer_schema' | 'unreadable_session' | 'inconsistent_points',
    /** The damaged run, so the screen can name it; null when the whole database is affected. */
    readonly clientId: string | null = null,
  ) {
    super(message);
    this.name = 'RecordingDatabaseError';
  }
}

/**
 * v1: the recording (its owner, the state machine snapshot as JSON and the auto-pause settings
 * copied when the run starts) and its points, one row each.
 */
const V1 = `
CREATE TABLE recording (
  client_id    TEXT    NOT NULL PRIMARY KEY,
  user_id      TEXT    NOT NULL CHECK (user_id <> ''),
  state        TEXT    NOT NULL CHECK (state IN ('idle', 'recording', 'paused', 'finished')),
  session_json TEXT    NOT NULL,
  auto_pause_json TEXT NOT NULL,
  version      INTEGER NOT NULL CHECK (version >= 0),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX recording_state_updated ON recording (state, updated_at);
CREATE TABLE recording_point (
  client_id   TEXT    NOT NULL REFERENCES recording (client_id) ON DELETE CASCADE,
  seq         INTEGER NOT NULL CHECK (seq >= 0),
  segment     INTEGER NOT NULL CHECK (segment >= 0),
  recorded_at INTEGER NOT NULL,
  lat         REAL    NOT NULL,
  lon         REAL    NOT NULL,
  altitude_m  REAL,
  accuracy_m  REAL,
  speed_mps   REAL,
  PRIMARY KEY (client_id, seq)
) WITHOUT ROWID;
`;

export const RECORDING_MIGRATIONS: readonly string[] = [V1, UPLOAD_QUEUE_MIGRATION_V2];

/**
 * Connection settings every driver applies on open. WAL lets a reader see committed data while a
 * write is in progress; `synchronous = FULL` syncs every commit to disk, so a point survives a
 * power cut too (one sync every ~2 s while recording). The busy timeout goes first: switching to
 * WAL needs a lock, and without it a second connection would fail instead of waiting.
 */
export function configureRecordingConnection(driver: SqlDriver): void {
  driver.exec(
    'PRAGMA busy_timeout = 2000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;',
  );
}

/** Applies the pending migrations and returns the schema version the database ends at. */
export function migrateRecordingDatabase(
  driver: SqlDriver,
  migrations: readonly string[] = RECORDING_MIGRATIONS,
): number {
  return inTransaction(driver, () => {
    const current = driver.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
    if (current > migrations.length) {
      // Written by a newer app version: never touch it, the run in it must survive.
      throw new RecordingDatabaseError(
        `Recording database is at schema ${current}; this app knows up to ${migrations.length}`,
        'newer_schema',
      );
    }
    for (const migration of migrations.slice(current)) {
      driver.exec(migration);
    }
    if (current < migrations.length) {
      // PRAGMA takes no parameters; the value is an integer from this file.
      driver.exec(`PRAGMA user_version = ${migrations.length}`);
    }
    return migrations.length;
  });
}

/** Configures a freshly opened connection and brings its schema up to date. */
export function prepareRecordingDatabase(driver: SqlDriver): void {
  configureRecordingConnection(driver);
  migrateRecordingDatabase(driver);
}
