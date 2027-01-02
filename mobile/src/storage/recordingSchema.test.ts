import {
  RECORDING_MIGRATIONS,
  RecordingDatabaseError,
  configureRecordingConnection,
  migrateRecordingDatabase,
  prepareRecordingDatabase,
} from './recordingSchema';
import { inTransaction, type SqlDriver } from './sqlDriver';
import { openNodeSqliteDriver } from './testing/nodeSqliteDriver';

function tableNames(driver: SqlDriver): string[] {
  return driver
    .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .map((row) => row.name);
}

/** Columns of the recording table as `name notnull`, in order. */
function recordingColumns(driver: SqlDriver): string[] {
  return driver
    .all<{ name: string; notnull: number }>('PRAGMA table_info(recording)')
    .map((column) => `${column.name} ${column.notnull}`);
}

const V1_RECORDING_COLUMNS = [
  'client_id 1',
  'user_id 1',
  'state 1',
  'session_json 1',
  'auto_pause_json 1',
  'version 1',
  'created_at 1',
  'updated_at 1',
];

function userVersion(driver: SqlDriver): number {
  return driver.get<{ user_version: number }>('PRAGMA user_version')!.user_version;
}

describe('recording database schema', () => {
  let driver: SqlDriver;

  beforeEach(() => {
    driver = openNodeSqliteDriver(':memory:');
    configureRecordingConnection(driver);
  });

  afterEach(() => {
    driver.close();
  });

  it('waits for a busy database before switching to WAL', () => {
    const executed: string[] = [];
    configureRecordingConnection({ ...driver, exec: (sql) => executed.push(sql) });
    const sql = executed.join(' ');
    expect(sql.indexOf('busy_timeout')).toBeGreaterThanOrEqual(0);
    expect(sql.indexOf('busy_timeout')).toBeLessThan(sql.indexOf('journal_mode'));
  });

  it('creates every table on an empty database and records the schema version', () => {
    expect(migrateRecordingDatabase(driver)).toBe(RECORDING_MIGRATIONS.length);
    expect(tableNames(driver)).toEqual(['recording', 'recording_point', 'recording_upload']);
    expect(recordingColumns(driver)).toEqual(V1_RECORDING_COLUMNS);
    expect(userVersion(driver)).toBe(2);
  });

  it('does nothing when the schema is already up to date', () => {
    migrateRecordingDatabase(driver);
    driver.run("INSERT INTO recording VALUES ('a', 'u', 'recording', '{}', '{}', 0, 1, 1)");
    expect(() => prepareRecordingDatabase(driver)).not.toThrow();
    expect(userVersion(driver)).toBe(2);
    expect(recordingColumns(driver)).toEqual(V1_RECORDING_COLUMNS);
    expect(driver.all('SELECT client_id FROM recording')).toEqual([{ client_id: 'a' }]);
  });

  it('adds the upload queue to a v1 database and keeps its runs (CTZ-34)', () => {
    migrateRecordingDatabase(driver, RECORDING_MIGRATIONS.slice(0, 1));
    expect(userVersion(driver)).toBe(1);
    driver.run("INSERT INTO recording VALUES ('a', 'u', 'finished', '{}', '{}', 0, 1, 1)");
    driver.run(
      "INSERT INTO recording_point VALUES ('a', 0, 0, 1, 18.47, -69.94, NULL, NULL, NULL)",
    );

    expect(migrateRecordingDatabase(driver)).toBe(2);

    expect(driver.all('SELECT client_id FROM recording')).toEqual([{ client_id: 'a' }]);
    expect(driver.all('SELECT seq FROM recording_point')).toEqual([{ seq: 0 }]);
    expect(driver.all('SELECT client_id FROM recording_upload')).toEqual([]);
  });

  it('refuses a database written by a newer app and leaves it untouched', () => {
    migrateRecordingDatabase(driver);
    driver.run("INSERT INTO recording VALUES ('a', 'u', 'recording', '{}', '{}', 0, 1, 1)");
    driver.exec('PRAGMA user_version = 9');

    let caught: unknown = null;
    try {
      migrateRecordingDatabase(driver);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RecordingDatabaseError);
    expect((caught as RecordingDatabaseError).code).toBe('newer_schema');
    expect(userVersion(driver)).toBe(9);
    expect(driver.all('SELECT client_id FROM recording')).toEqual([{ client_id: 'a' }]);
  });

  it('rolls back every pending migration when one fails', () => {
    const broken = [...RECORDING_MIGRATIONS, 'CREATE TABLE extra (id TEXT); NOT VALID SQL;'];
    expect(() => migrateRecordingDatabase(driver, broken)).toThrow();
    expect(tableNames(driver)).toEqual([]);
    expect(userVersion(driver)).toBe(0);
  });

  it('enforces the constraints: valid state, existing recording, unique seq', () => {
    migrateRecordingDatabase(driver);
    expect(() =>
      driver.run("INSERT INTO recording VALUES ('a', 'u', 'flying', '{}', '{}', 0, 1, 1)"),
    ).toThrow();
    expect(() =>
      driver.run("INSERT INTO recording VALUES ('a', '', 'recording', '{}', '{}', 0, 1, 1)"),
    ).toThrow();
    expect(() =>
      driver.run(
        "INSERT INTO recording_point VALUES ('nobody', 0, 0, 1, 18.4, -69.9, NULL, NULL, NULL)",
      ),
    ).toThrow();
    driver.run("INSERT INTO recording VALUES ('a', 'u', 'recording', '{}', '{}', 0, 1, 1)");
    const point =
      "INSERT INTO recording_point VALUES ('a', 0, 0, 1, 18.4, -69.9, NULL, NULL, NULL)";
    driver.run(point);
    expect(() => driver.run(point)).toThrow();

    driver.run("DELETE FROM recording WHERE client_id = 'a'");
    expect(driver.all('SELECT * FROM recording_point')).toEqual([]);
  });
});

describe('inTransaction', () => {
  it('commits everything the work wrote, or nothing if it throws', () => {
    const driver = openNodeSqliteDriver(':memory:');
    driver.exec('CREATE TABLE t (n INTEGER NOT NULL)');

    expect(
      inTransaction(driver, () => {
        driver.run('INSERT INTO t VALUES (?)', [1]);
        return 'done';
      }),
    ).toBe('done');
    expect(() =>
      inTransaction(driver, () => {
        driver.run('INSERT INTO t VALUES (?)', [2]);
        throw new Error('the app died here');
      }),
    ).toThrow('the app died here');

    expect(driver.all('SELECT n FROM t')).toEqual([{ n: 1 }]);
    driver.close();
  });
});
