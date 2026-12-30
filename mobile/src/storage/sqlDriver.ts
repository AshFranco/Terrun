/**
 * The few synchronous SQLite calls the recording store needs (CTZ-33). The app runs them on
 * expo-sqlite (`expoSqliteDriver.ts`); the tests run the same SQL on Node's built-in SQLite
 * (`testing/nodeSqliteDriver.ts`), so the contract checks real SQL, constraints and transactions.
 * Keep this surface small: every method must behave the same on both drivers.
 */
export type SqlValue = string | number | null;

export type SqlRow = Record<string, SqlValue>;

export type SqlDriver = {
  /** Runs one or more statements without parameters (schema, PRAGMA, BEGIN, COMMIT). */
  exec(sql: string): void;
  /** Runs one statement that returns no rows. */
  run(sql: string, params?: readonly SqlValue[]): void;
  /** First row of a query, or null when there is none. */
  get<T extends SqlRow>(sql: string, params?: readonly SqlValue[]): T | null;
  all<T extends SqlRow>(sql: string, params?: readonly SqlValue[]): T[];
  close(): void;
};

/**
 * Runs `work` in one write transaction: everything it wrote is committed together, or rolled back
 * together if it throws. `BEGIN IMMEDIATE` takes the write lock up front, so a second connection
 * waits (busy timeout) instead of failing halfway through.
 */
export function inTransaction<T>(driver: SqlDriver, work: () => T): T {
  driver.exec('BEGIN IMMEDIATE');
  let result: T;
  try {
    result = work();
  } catch (error) {
    try {
      driver.exec('ROLLBACK');
    } catch {
      // SQLite may have rolled back on its own (for example, disk full); the first error matters.
    }
    throw error;
  }
  driver.exec('COMMIT');
  return result;
}
