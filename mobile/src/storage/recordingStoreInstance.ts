import {
  createSqliteUploadQueueStore,
  type UploadQueueStore,
} from '@/recording/upload/uploadQueueStore';

import { openExpoSqliteDriver } from './expoSqliteDriver';
import type { RecordingStore } from './recordingStore';
import { createSqliteRecordingStore } from './sqliteRecordingStore';

type RecordingDatabase = { recordings: RecordingStore; uploads: UploadQueueStore };

let instance: RecordingDatabase | null = null;

/** Opens `terrun-recording.db` on first use; one JS runtime keeps a single connection to it. */
function getRecordingDatabase(): RecordingDatabase {
  if (!instance) {
    const driver = openExpoSqliteDriver();
    // The recording store brings the schema up to date, with the queue's table (migration v2).
    const recordings = createSqliteRecordingStore(driver);
    instance = { recordings, uploads: createSqliteUploadQueueStore(driver) };
  }
  return instance;
}

/** The SQLite store of the app (D-68, D-86), shared by the location task and P-08. */
export function getRecordingStore(): RecordingStore {
  return getRecordingDatabase().recordings;
}

/** The upload queue's table (CTZ-34), on the same connection as the runs it uploads. */
export function getUploadQueueStore(): UploadQueueStore {
  return getRecordingDatabase().uploads;
}
