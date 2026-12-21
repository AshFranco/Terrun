/**
 * `SqlDriver` on Node's built-in SQLite (`node:sqlite`, Node 22.13 or later), for tests only: it
 * runs the store's real SQL in Jest. The app uses `expoSqliteDriver.ts`.
 */
import { DatabaseSync } from 'node:sqlite';

import type { SqlDriver, SqlRow, SqlValue } from '../sqlDriver';

/** Opens a database file, or a private in-memory one with `':memory:'`. */
export function openNodeSqliteDriver(path: string): SqlDriver {
  const db = new DatabaseSync(path);
  return {
    exec(sql) {
      db.exec(sql);
    },
    run(sql, params: readonly SqlValue[] = []) {
      db.prepare(sql).run(...params);
    },
    get<T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) {
      const row = db.prepare(sql).get(...params);
      return row ? ({ ...row } as T) : null;
    },
    all<T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) {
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
