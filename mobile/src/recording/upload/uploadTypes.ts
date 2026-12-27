import type { ActivityStatus, ActivityType } from '@/api';

/**
 * Minimal synchronous SQLite driver interface (`CTZ-34`, `D-68`, `D-86`).
 * Structurally identical to `SqlDriver` in `CTZ-33` (`mobile/src/storage/sqlDriver.ts`) so the
 * expo-sqlite and `node:sqlite` drivers plug in directly without an adapter.
 */
export type UploadSqlValue = string | number | null;
export type UploadSqlRow = Record<string, UploadSqlValue>;

export type UploadSqlDriver = {
  exec(sql: string): void;
  run(sql: string, params?: readonly UploadSqlValue[]): void;
  get<T extends UploadSqlRow>(sql: string, params?: readonly UploadSqlValue[]): T | null;
  all<T extends UploadSqlRow>(sql: string, params?: readonly UploadSqlValue[]): T[];
  close(): void;
};

/** Structural match for `RecordedPoint` in `CTZ-33` (`recordingSession.ts`). */
export type UploadRecordedPoint = {
  seq: number;
  segment: number;
  recordedAt: number;
  lat: number;
  lon: number;
  altitudeM: number | null;
  accuracyM: number | null;
  speedMps: number | null;
};

/** Structural subset of `RecordingSession` in `CTZ-33` needed to build `POST /activities`. */
export type UploadRecordingSessionSnapshot = {
  state: 'idle' | 'recording' | 'paused' | 'finished';
  startedAt: number | null;
  endedAt: number | null;
  distanceM: number;
};

/** Structural subset of `StoredRecording` in `CTZ-33` (`recordingStore.ts`, `D-86`). */
export type UploadStoredRecording = {
  clientId: string;
  userId: string;
  session: UploadRecordingSessionSnapshot;
};

/** Structural subset of `RecordingStore` in `CTZ-33` (`recordingStore.ts`, `D-86`). */
export type UploadRecordingSource = {
  get(clientId: string): UploadStoredRecording | null;
  listPoints(clientId: string): UploadRecordedPoint[];
  remove(clientId: string): void;
};

export type UploadStatus = 'queued' | 'uploading' | 'failed';

export type UploadQueueEntry = {
  clientId: string;
  userId: string;
  activityType: ActivityType;
  shoeId: string | null;
  device: string | null;
  appVersion: string | null;
  status: UploadStatus;
  attempts: number;
  nextAttemptAt: number;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  createdAt: number;
  updatedAt: number;
};

export type EnqueueRecordingInput = {
  clientId: string;
  userId: string;
  activityType: ActivityType;
  shoeId?: string | null;
  device?: string | null;
  appVersion?: string | null;
};

export type UploadAttemptOutcome =
  | {
      outcome: 'uploaded';
      clientId: string;
      activityId: string;
      activityStatus: ActivityStatus;
    }
  | {
      outcome: 'queued';
      clientId: string;
      nextAttemptAt: number;
      pausedForAuth?: boolean;
    }
  | {
      outcome: 'failed';
      clientId: string;
      errorCode: string;
      errorMessage: string;
    }
  | {
      outcome: 'unreadable';
      clientId: string;
    }
  | {
      outcome: 'skipped';
      clientId: string;
    };

export type UploadedActivityEvent = {
  clientId: string;
  activityId: string;
  activityStatus: ActivityStatus;
};

const RECORDING_DB_ERROR_CODES = new Set([
  'newer_schema',
  'unreadable_session',
  'inconsistent_points',
]);

/**
 * Detects `RecordingDatabaseError` from `CTZ-33` (`D-86`) without requiring a circular import.
 * The upload queue must never mutate or delete a damaged run; it skips it so the run survives.
 */
export function isRecordingDatabaseError(error: unknown): boolean {
  if (!(error instanceof Error) || error.name !== 'RecordingDatabaseError') {
    return false;
  }

  const code = (error as Error & { code?: unknown }).code;
  return typeof code === 'string' && RECORDING_DB_ERROR_CODES.has(code);
}
