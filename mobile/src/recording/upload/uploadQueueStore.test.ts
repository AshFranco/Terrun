import { DatabaseSync } from 'node:sqlite';

import {
  createMemoryUploadQueueStore,
  createSqliteUploadQueueStore,
  type UploadQueueStore,
} from './uploadQueueStore';
import { UPLOAD_QUEUE_MIGRATION_V2 } from './uploadSchema';
import type { UploadSqlDriver, UploadSqlRow, UploadSqlValue } from './uploadTypes';

const USER_A = '01937c6a-1111-7000-8000-000000000001';
const USER_B = '01937c6a-2222-7000-8000-000000000002';
const RUN_1 = '01937c6a-3401-7000-8000-000000000001';
const RUN_2 = '01937c6a-3402-7000-8000-000000000002';
const RUN_B = '01937c6a-3403-7000-8000-000000000003';

/** Exact `V1` schema from `CTZ-33` (`D-68`, `D-86`) so migration v2 is tested against real foreign keys. */
const CTZ33_SCHEMA_V1 = `
CREATE TABLE recording (
  client_id       TEXT    NOT NULL PRIMARY KEY,
  user_id         TEXT    NOT NULL CHECK (user_id <> ''),
  state           TEXT    NOT NULL CHECK (state IN ('idle', 'recording', 'paused', 'finished')),
  session_json    TEXT    NOT NULL,
  auto_pause_json TEXT    NOT NULL,
  version         INTEGER NOT NULL CHECK (version >= 0),
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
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

function openNodeTestDriver(): UploadSqlDriver {
  const db = new DatabaseSync(':memory:');
  return {
    exec(sql) {
      db.exec(sql);
    },
    run(sql, params: readonly UploadSqlValue[] = []) {
      db.prepare(sql).run(...params);
    },
    get<T extends UploadSqlRow>(sql: string, params: readonly UploadSqlValue[] = []) {
      const row = db.prepare(sql).get(...params);
      return row ? ({ ...row } as T) : null;
    },
    all<T extends UploadSqlRow>(sql: string, params: readonly UploadSqlValue[] = []) {
      return db
        .prepare(sql)
        .all(...params)
        .map((row) => ({ ...row }) as T);
    },
    close() {
      db.close();
    },
  };
}

function seedParentRecording(driver: UploadSqlDriver, clientId: string, userId: string): void {
  driver.run(
    `INSERT INTO recording (client_id, user_id, state, session_json, auto_pause_json, version, created_at, updated_at)
     VALUES (?, ?, 'finished', '{}', '{}', 1, 1000, 1000)`,
    [clientId, userId],
  );
}

function runContractSuite(
  label: string,
  createFixture: () => {
    store: UploadQueueStore;
    seedRecording: (clientId: string, userId: string) => void;
    cleanup: () => void;
  },
) {
  describe(`UploadQueueStore contract (${label})`, () => {
    let fixture: ReturnType<typeof createFixture>;

    beforeEach(() => {
      fixture = createFixture();
      fixture.seedRecording(RUN_1, USER_A);
      fixture.seedRecording(RUN_2, USER_A);
      fixture.seedRecording(RUN_B, USER_B);
    });

    afterEach(() => {
      fixture.cleanup();
    });

    it('enqueues idempotently and scopes listing and due queries strictly to the signed-in user', () => {
      const first = fixture.store.enqueue(
        { clientId: RUN_1, userId: USER_A, activityType: 'run', device: 'android 35' },
        1_000,
      );
      const duplicate = fixture.store.enqueue(
        { clientId: RUN_1, userId: USER_A, activityType: 'walk', device: 'ignored' },
        2_000,
      );
      fixture.store.enqueue({ clientId: RUN_B, userId: USER_B, activityType: 'jog' }, 1_100);

      expect(duplicate).toEqual(first);
      expect(fixture.store.listForUser(USER_A).map((e) => e.clientId)).toEqual([RUN_1]);
      expect(fixture.store.listForUser(USER_B).map((e) => e.clientId)).toEqual([RUN_B]);
      expect(fixture.store.findNextDueForUser(USER_A, 1_000)?.clientId).toBe(RUN_1);
      expect(fixture.store.findNextDueForUser(USER_B, 1_000)).toBeNull();
      expect(fixture.store.findNextDueForUser(USER_B, 1_100)?.clientId).toBe(RUN_B);
    });

    it('claims uploading atomically, updates retry backoff, pauses auth without incrementing attempts, and recovers crashes', () => {
      fixture.store.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);

      expect(fixture.store.markUploading(RUN_1, 1_010)).toBe(true);
      expect(fixture.store.markUploading(RUN_1, 1_020)).toBe(false);

      // Auth pause resets status to queued without bumping attempts
      fixture.store.markAuthPaused(RUN_1, {
        nextAttemptAt: 6_000,
        errorCode: 'INVALID_TOKEN',
        errorMessage: 'Sesión expirada',
        now: 1_030,
      });
      expect(fixture.store.get(RUN_1)).toMatchObject({
        status: 'queued',
        attempts: 0,
        nextAttemptAt: 6_000,
      });

      // Retryable error increments attempts and schedules backoff
      expect(fixture.store.markUploading(RUN_1, 6_000)).toBe(true);
      fixture.store.markRetryQueued(RUN_1, {
        attempts: 1,
        nextAttemptAt: 11_000,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Sin conexión',
        now: 6_050,
      });
      expect(fixture.store.findNextDueForUser(USER_A, 10_999)).toBeNull();
      expect(fixture.store.findNextAttemptAtForUser(USER_A)).toBe(11_000);

      // Manual requeue makes it due immediately
      expect(fixture.store.requeueAllForUserNow(USER_A, 7_000)).toBe(1);
      expect(fixture.store.findNextDueForUser(USER_A, 7_000)?.clientId).toBe(RUN_1);

      // Simulate app kill mid-upload -> recoverInterruptedUploads resets back to queued
      expect(fixture.store.markUploading(RUN_1, 7_010)).toBe(true);
      expect(fixture.store.recoverInterruptedUploads(8_000)).toBe(1);
      expect(fixture.store.get(RUN_1)).toMatchObject({
        status: 'queued',
        nextAttemptAt: 8_000,
      });
    });

    it('queues only the finished runs of that runner that are not queued yet', () => {
      fixture.store.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'walk' }, 1_000);
      const defaults = { userId: USER_A, activityType: 'run', device: 'android 35' } as const;

      expect(fixture.store.enqueueMissingFinished(defaults, 2_000)).toBe(1);
      expect(fixture.store.enqueueMissingFinished(defaults, 3_000)).toBe(0);

      expect(fixture.store.get(RUN_1)).toMatchObject({ activityType: 'walk', createdAt: 1_000 });
      expect(fixture.store.get(RUN_2)).toMatchObject({
        userId: USER_A,
        activityType: 'run',
        device: 'android 35',
        status: 'queued',
        nextAttemptAt: 2_000,
      });
      expect(fixture.store.get(RUN_B)).toBeNull();
    });

    it('marks permanent failures and removes entries cleanly', () => {
      fixture.store.enqueue({ clientId: RUN_2, userId: USER_A, activityType: 'walk' }, 1_000);
      fixture.store.markFailed(RUN_2, {
        errorCode: 'ACTIVITY_OVERLAP',
        errorMessage: 'Se superpone',
        now: 2_000,
      });

      expect(fixture.store.get(RUN_2)).toMatchObject({
        status: 'failed',
        lastErrorCode: 'ACTIVITY_OVERLAP',
      });
      expect(fixture.store.findNextDueForUser(USER_A, 99_999)).toBeNull();
      expect(fixture.store.findNextAttemptAtForUser(USER_A)).toBeNull();

      fixture.store.remove(RUN_2);
      expect(fixture.store.get(RUN_2)).toBeNull();
    });
  });
}

runContractSuite('memory', () => ({
  store: createMemoryUploadQueueStore((userId) => (userId === USER_A ? [RUN_1, RUN_2] : [RUN_B])),
  seedRecording: () => undefined,
  cleanup: () => undefined,
}));

runContractSuite('SQLite v2 on node:sqlite', () => {
  const driver = openNodeTestDriver();
  driver.exec('PRAGMA foreign_keys = ON;');
  driver.exec(CTZ33_SCHEMA_V1);
  driver.exec(UPLOAD_QUEUE_MIGRATION_V2);
  return {
    store: createSqliteUploadQueueStore(driver),
    seedRecording: (clientId, userId) => seedParentRecording(driver, clientId, userId),
    cleanup: () => driver.close(),
  };
});

describe('SQLite v2 foreign-key cascade and constraints (D-68, D-86)', () => {
  it('cascades DELETE from recording to recording_upload automatically and enforces FK integrity', () => {
    const driver = openNodeTestDriver();
    try {
      driver.exec('PRAGMA foreign_keys = ON;');
      driver.exec(CTZ33_SCHEMA_V1);
      driver.exec(UPLOAD_QUEUE_MIGRATION_V2);

      const store = createSqliteUploadQueueStore(driver);

      // Cannot enqueue a clientId that does not exist in `recording`
      expect(() =>
        store.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000),
      ).toThrow();

      seedParentRecording(driver, RUN_1, USER_A);
      store.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);
      expect(store.get(RUN_1)?.clientId).toBe(RUN_1);

      // Deleting the parent recording cascades to `recording_upload`
      driver.run('DELETE FROM recording WHERE client_id = ?', [RUN_1]);
      expect(store.get(RUN_1)).toBeNull();
    } finally {
      driver.close();
    }
  });
});
