/**
 * `SqlDriver` on expo-sqlite (D-68), the one the app uses. Synchronous calls on purpose: a point
 * is on disk before the next GPS fix is handled. Not imported by tests, which use
 * `testing/nodeSqliteDriver.ts` with the same SQL.
 */
import { openDatabaseSync } from 'expo-sqlite';

import type { SqlDriver, SqlRow, SqlValue } from './sqlDriver';

export const RECORDING_DATABASE_NAME = 'terrun-recording.db';

export function openExpoSqliteDriver(name: string = RECORDING_DATABASE_NAME): SqlDriver {
  const db = openDatabaseSync(name);
  return {
    exec(sql) {
      db.execSync(sql);
    },
    run(sql, params: readonly SqlValue[] = []) {
      db.runSync(sql, [...params]);
    },
    get<T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) {
      return db.getFirstSync<T>(sql, [...params]);
    },
    all<T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) {
      return db.getAllSync<T>(sql, [...params]);
    },
    close() {
      db.closeSync();
    },
  };
}
