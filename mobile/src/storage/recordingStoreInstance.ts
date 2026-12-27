import { openExpoSqliteDriver } from './expoSqliteDriver';
import type { RecordingStore } from './recordingStore';
import { createSqliteRecordingStore } from './sqliteRecordingStore';

let instance: RecordingStore | null = null;

/**
 * The SQLite store of the app (D-68, D-86), opened on first use and shared by the location task
 * and P-08, so one JS runtime keeps a single connection to `terrun-recording.db`.
 */
export function getRecordingStore(): RecordingStore {
  instance ??= createSqliteRecordingStore(openExpoSqliteDriver());
  return instance;
}
