import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  applyLocation,
  createRecordingSession,
  startRecording,
} from '@/recording/recordingSession';
import { AUTO_PAUSE_FALLBACK } from '@/recording/autoPauseFallback';

import { RecordingStoreError, type RecordingStore } from './recordingStore';
import { describeRecordingStoreContract } from './recordingStore.contract';
import { RecordingDatabaseError } from './recordingSchema';
import { createSqliteRecordingStore } from './sqliteRecordingStore';
import type { SqlDriver } from './sqlDriver';
import { openNodeSqliteDriver } from './testing/nodeSqliteDriver';

describeRecordingStoreContract('SQLite', () =>
  createSqliteRecordingStore(openNodeSqliteDriver(':memory:')),
);

const T0 = Date.UTC(2026, 11, 21, 6, 0, 0);
const s = (seconds: number): number => T0 + seconds * 1000;
const settings = { isEnabled: true, ...AUTO_PAUSE_FALLBACK };
const userId = 'a7c0e5b2-0000-4000-8000-0000000000a1';
const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';

function fix(seconds: number, northSteps: number) {
  return {
    recordedAt: s(seconds),
    lat: 18.4861 + northSteps * 0.0001,
    lon: -69.9312,
    altitudeM: 20,
    accuracyM: 5,
    speedMps: 3,
  };
}

/** Starts a run and stores `count` points, the way the location task will. */
function recordPoints(store: RecordingStore, count: number): void {
  store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
  let { session, version } = store.get(id)!;
  for (let step = 1; step <= count; step += 1) {
    const result = applyLocation(session, fix(step * 2, step), settings);
    session = result.session;
    version = store.appendPoint(id, result.point!, session, version, s(step * 2));
  }
}

function errorOf(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  return null;
}

describe('SQLite recording store on a database file', () => {
  let dir: string;
  let file: string;
  let opened: SqlDriver[];

  function open(): SqlDriver {
    const driver = openNodeSqliteDriver(file);
    opened.push(driver);
    return driver;
  }

  function close(driver: SqlDriver): void {
    driver.close();
    opened = opened.filter((other) => other !== driver);
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'terrun-recording-'));
    file = join(dir, 'recording.db');
    opened = [];
  });

  afterEach(() => {
    opened.forEach((driver) => driver.close());
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps the run when the app reopens the file, and migrating again changes nothing', () => {
    const first = open();
    recordPoints(createSqliteRecordingStore(first), 3);
    const before = createSqliteRecordingStore(first).get(id);
    close(first);

    const reopened = open();
    const store = createSqliteRecordingStore(reopened);
    expect(reopened.get('PRAGMA user_version')).toEqual({ user_version: 1 });
    expect(store.findUnfinished(userId)).toEqual(before);
    expect(store.get(id)!.version).toBe(3);
    expect(store.listPoints(id).map((point) => point.seq)).toEqual([0, 1, 2]);
  });

  it('keeps the auto-pause settings of the run when the app reopens the file', () => {
    const autoPause = {
      isEnabled: false,
      pauseSpeedMps: 0.8,
      pauseDelayS: 15,
      resumeSpeedMps: 1.4,
    };
    const first = open();
    createSqliteRecordingStore(first).create(
      id,
      userId,
      startRecording(createRecordingSession(), s(0)),
      autoPause,
      s(0),
    );
    close(first);

    const store = createSqliteRecordingStore(open());
    expect(store.get(id)!.autoPause).toEqual(autoPause);
    expect(store.findUnfinished(userId)!.autoPause).toEqual(autoPause);
  });

  it('rolls the point back when the write fails before the session is updated', () => {
    const driver = open();
    let failSessionUpdate = false;
    const failing: SqlDriver = {
      ...driver,
      run(sql, params) {
        if (failSessionUpdate && sql.startsWith('UPDATE recording')) {
          throw new Error('the app died here');
        }
        driver.run(sql, params);
      },
    };
    const store = createSqliteRecordingStore(failing);
    recordPoints(store, 1);
    const { session, version } = store.get(id)!;
    const next = applyLocation(session, fix(4, 2), settings);

    failSessionUpdate = true;
    expect(() => store.appendPoint(id, next.point!, next.session, version, s(4))).toThrow(
      'the app died here',
    );
    expect(store.listPoints(id)).toHaveLength(1);
    expect(store.get(id)).toMatchObject({ session, version: 1 });

    failSessionUpdate = false;
    expect(store.appendPoint(id, next.point!, next.session, version, s(4))).toBe(2);
  });

  it('loses only the write in flight when the connection closes before COMMIT', () => {
    const first = open();
    recordPoints(createSqliteRecordingStore(first), 2);
    first.exec('BEGIN IMMEDIATE');
    first.run('INSERT INTO recording_point VALUES (?, 2, 0, ?, 18.49, -69.93, NULL, NULL, NULL)', [
      id,
      s(6),
    ]);
    close(first);

    const store = createSqliteRecordingStore(open());
    expect(store.listPoints(id)).toHaveLength(2);
    expect(store.get(id)).toMatchObject({ version: 2, session: { nextSeq: 2 } });
  });

  it('rejects as stale a write from a second connection that read an older version', () => {
    const storeA = createSqliteRecordingStore(open());
    const storeB = createSqliteRecordingStore(open());
    recordPoints(storeA, 1);

    const seenByB = storeB.get(id)!;
    const fromA = storeA.get(id)!;
    const nextA = applyLocation(fromA.session, fix(4, 2), settings);
    storeA.appendPoint(id, nextA.point!, nextA.session, fromA.version, s(4));

    const nextB = applyLocation(seenByB.session, fix(5, 2), settings);
    const error = errorOf(() =>
      storeB.appendPoint(id, nextB.point!, nextB.session, seenByB.version, s(5)),
    );
    expect(error).toBeInstanceOf(RecordingStoreError);
    expect((error as RecordingStoreError).code).toBe('stale');
    expect(storeB.get(id)).toMatchObject({ version: 2, session: nextA.session });
    expect(storeB.listPoints(id)).toHaveLength(2);
  });

  it('refuses to read a session that does not match its points, and deletes nothing', () => {
    const driver = open();
    const store = createSqliteRecordingStore(driver);
    recordPoints(store, 3);
    driver.run('DELETE FROM recording_point WHERE client_id = ? AND seq = 2', [id]);

    for (const read of [() => store.get(id), () => store.findUnfinished(userId)]) {
      const error = errorOf(read);
      expect(error).toBeInstanceOf(RecordingDatabaseError);
      expect(error).toMatchObject({ code: 'inconsistent_points', clientId: id });
    }
    expect(store.listPoints(id)).toHaveLength(2);
    expect(driver.get('SELECT COUNT(*) AS n FROM recording')).toEqual({ n: 1 });
  });

  it('refuses to read a session it cannot parse, and deletes nothing', () => {
    const driver = open();
    const store = createSqliteRecordingStore(driver);
    recordPoints(store, 1);
    driver.run("UPDATE recording SET session_json = '{not json' WHERE client_id = ?", [id]);

    const error = errorOf(() => store.findUnfinished(userId));
    expect(error).toBeInstanceOf(RecordingDatabaseError);
    expect(error).toMatchObject({ code: 'unreadable_session', clientId: id });
    expect(store.listPoints(id)).toHaveLength(1);
  });

  it.each([
    ['JSON that does not parse', '{not json'],
    ['null', 'null'],
    [
      'a missing numeric field',
      JSON.stringify({ isEnabled: true, pauseSpeedMps: 0.5, resumeSpeedMps: 1 }),
    ],
    ['a number stored as text', JSON.stringify({ ...settings, pauseDelayS: '10' })],
    [
      'a missing preference',
      JSON.stringify({ pauseSpeedMps: 0.5, pauseDelayS: 10, resumeSpeedMps: 1 }),
    ],
  ])('refuses auto-pause settings with %s, and deletes nothing', (_label, autoPauseJson) => {
    const driver = open();
    const store = createSqliteRecordingStore(driver);
    recordPoints(store, 1);
    driver.run('UPDATE recording SET auto_pause_json = ? WHERE client_id = ?', [autoPauseJson, id]);

    for (const read of [() => store.get(id), () => store.findUnfinished(userId)]) {
      const error = errorOf(read);
      expect(error).toBeInstanceOf(RecordingDatabaseError);
      expect(error).toMatchObject({ code: 'unreadable_session', clientId: id });
    }
    expect(store.listPoints(id)).toHaveLength(1);
    expect(driver.get('SELECT COUNT(*) AS n FROM recording')).toEqual({ n: 1 });
  });
});
