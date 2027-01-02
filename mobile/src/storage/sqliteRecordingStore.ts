/**
 * `RecordingStore` on SQLite (CTZ-33, D-68): the version the app uses. Each write is one
 * transaction that checks the recording (exists, not finished, expected version) and, for a point,
 * the next `seq`; a forced close mid-write leaves either the whole write or none of it.
 *
 * Reads check that the stored session matches its points (`nextSeq` is the next `seq`). They
 * never repair or delete anything: a mismatch, or a session or auto-pause settings that cannot be
 * read, throws a `RecordingDatabaseError` and the run stays on disk.
 */
import type {
  AutoPauseSettings,
  RecordedPoint,
  RecordingSession,
} from '@/recording/recordingSession';

import { RecordingStoreError, type RecordingStore, type StoredRecording } from './recordingStore';
import { RecordingDatabaseError, prepareRecordingDatabase } from './recordingSchema';
import { inTransaction, type SqlDriver } from './sqlDriver';

type RecordingRow = {
  client_id: string;
  user_id: string;
  state: string;
  session_json: string;
  auto_pause_json: string;
  version: number;
  updated_at: number;
  /** The `seq` the next point must have, from the points table (same snapshot as the row). */
  next_seq: number;
};

type PointRow = {
  seq: number;
  segment: number;
  recorded_at: number;
  lat: number;
  lon: number;
  altitude_m: number | null;
  accuracy_m: number | null;
  speed_mps: number | null;
};

const SELECT_RECORDING = `
SELECT r.client_id, r.user_id, r.state, r.session_json, r.auto_pause_json, r.version, r.updated_at,
       (SELECT COALESCE(MAX(p.seq) + 1, 0) FROM recording_point p WHERE p.client_id = r.client_id)
         AS next_seq
FROM recording r`;

function toStored(row: RecordingRow): StoredRecording {
  let session: RecordingSession;
  try {
    session = JSON.parse(row.session_json) as RecordingSession;
  } catch {
    session = null as unknown as RecordingSession;
  }
  if (!session || typeof session !== 'object' || session.state !== row.state) {
    throw new RecordingDatabaseError(
      `The session of recording ${row.client_id} cannot be read`,
      'unreadable_session',
      row.client_id,
    );
  }
  if (session.nextSeq !== row.next_seq) {
    throw new RecordingDatabaseError(
      `Recording ${row.client_id} expects seq ${session.nextSeq} next but its points end at ${row.next_seq}`,
      'inconsistent_points',
      row.client_id,
    );
  }
  return {
    clientId: row.client_id,
    userId: row.user_id,
    session,
    autoPause: toAutoPause(row),
    updatedAt: row.updated_at,
    version: row.version,
  };
}

/** The auto-pause settings of a row; JSON that does not parse or lacks a field is unreadable. */
function toAutoPause(row: RecordingRow): AutoPauseSettings {
  let parsed: Partial<Record<keyof AutoPauseSettings, unknown>> | null;
  try {
    parsed = JSON.parse(row.auto_pause_json) as typeof parsed;
  } catch {
    parsed = null;
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.isEnabled !== 'boolean' ||
    !isFiniteNumber(parsed.pauseSpeedMps) ||
    !isFiniteNumber(parsed.pauseDelayS) ||
    !isFiniteNumber(parsed.resumeSpeedMps)
  ) {
    throw new RecordingDatabaseError(
      `The auto-pause settings of recording ${row.client_id} cannot be read`,
      'unreadable_session',
      row.client_id,
    );
  }
  return {
    isEnabled: parsed.isEnabled,
    pauseSpeedMps: parsed.pauseSpeedMps,
    pauseDelayS: parsed.pauseDelayS,
    resumeSpeedMps: parsed.resumeSpeedMps,
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toPoint(row: PointRow): RecordedPoint {
  return {
    seq: row.seq,
    segment: row.segment,
    recordedAt: row.recorded_at,
    lat: row.lat,
    lon: row.lon,
    altitudeM: row.altitude_m,
    accuracyM: row.accuracy_m,
    speedMps: row.speed_mps,
  };
}

/**
 * Builds the store on an open connection, first bringing its schema up to date. The upload queue
 * (CTZ-34) uses the same driver: every transaction of both is synchronous, so in one JS runtime
 * they can never overlap.
 */
export function createSqliteRecordingStore(driver: SqlDriver): RecordingStore {
  prepareRecordingDatabase(driver);

  /** Checks, inside the write transaction, that the recording may be written. */
  function checkWritable(clientId: string, expectedVersion: number): void {
    const row = driver.get<{ state: string; version: number }>(
      'SELECT state, version FROM recording WHERE client_id = ?',
      [clientId],
    );
    if (!row) {
      throw new RecordingStoreError(`No recording with clientId ${clientId}`, 'not_found');
    }
    if (row.state === 'finished') {
      throw new RecordingStoreError(`Recording ${clientId} is already finished`, 'finished');
    }
    if (row.version !== expectedVersion) {
      throw new RecordingStoreError(
        `Recording ${clientId} is at version ${row.version}, not ${expectedVersion}`,
        'stale',
      );
    }
  }

  function writeSession(
    clientId: string,
    session: RecordingSession,
    expectedVersion: number,
    now: number,
  ): number {
    const version = expectedVersion + 1;
    driver.run(
      'UPDATE recording SET state = ?, session_json = ?, version = ?, updated_at = ? WHERE client_id = ?',
      [session.state, JSON.stringify(session), version, now, clientId],
    );
    return version;
  }

  return {
    create(clientId, userId, session, autoPause, now) {
      inTransaction(driver, () => {
        if (driver.get('SELECT 1 AS found FROM recording WHERE client_id = ?', [clientId])) {
          throw new RecordingStoreError(`Recording ${clientId} already exists`, 'already_exists');
        }
        driver.run(
          'INSERT INTO recording (client_id, user_id, state, session_json, auto_pause_json, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
          [
            clientId,
            userId,
            session.state,
            JSON.stringify(session),
            JSON.stringify(autoPause),
            now,
            now,
          ],
        );
      });
    },

    appendPoint(clientId, point, session, expectedVersion, now) {
      return inTransaction(driver, () => {
        checkWritable(clientId, expectedVersion);
        const next =
          driver.get<{ next: number }>(
            'SELECT COALESCE(MAX(seq) + 1, 0) AS next FROM recording_point WHERE client_id = ?',
            [clientId],
          )?.next ?? 0;
        if (point.seq !== next) {
          throw new RecordingStoreError(`Expected seq ${next}, got ${point.seq}`, 'out_of_order');
        }
        driver.run(
          'INSERT INTO recording_point (client_id, seq, segment, recorded_at, lat, lon, altitude_m, accuracy_m, speed_mps) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            clientId,
            point.seq,
            point.segment,
            point.recordedAt,
            point.lat,
            point.lon,
            point.altitudeM,
            point.accuracyM,
            point.speedMps,
          ],
        );
        return writeSession(clientId, session, expectedVersion, now);
      });
    },

    saveSession(clientId, session, expectedVersion, now) {
      return inTransaction(driver, () => {
        checkWritable(clientId, expectedVersion);
        return writeSession(clientId, session, expectedVersion, now);
      });
    },

    get(clientId) {
      const row = driver.get<RecordingRow>(`${SELECT_RECORDING} WHERE r.client_id = ?`, [clientId]);
      return row ? toStored(row) : null;
    },

    listPoints(clientId) {
      return driver
        .all<PointRow>(
          'SELECT seq, segment, recorded_at, lat, lon, altitude_m, accuracy_m, speed_mps FROM recording_point WHERE client_id = ? ORDER BY seq',
          [clientId],
        )
        .map(toPoint);
    },

    findUnfinished(userId) {
      const row = driver.get<RecordingRow>(
        `${SELECT_RECORDING} WHERE r.state IN ('recording', 'paused') AND r.user_id = COALESCE(?, r.user_id) ORDER BY r.updated_at DESC LIMIT 1`,
        [userId],
      );
      return row ? toStored(row) : null;
    },

    remove(clientId) {
      // The points go with it (ON DELETE CASCADE).
      driver.run('DELETE FROM recording WHERE client_id = ?', [clientId]);
    },
  };
}
