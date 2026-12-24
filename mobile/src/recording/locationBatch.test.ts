import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import { RecordingDatabaseError } from '@/storage/recordingSchema';
import { RecordingStoreError, type RecordingStore } from '@/storage/recordingStore';
import { createSqliteRecordingStore } from '@/storage/sqliteRecordingStore';
import { openNodeSqliteDriver } from '@/storage/testing/nodeSqliteDriver';

import { AUTO_PAUSE_FALLBACK } from './autoPauseFallback';
import { processLocationBatch } from './locationBatch';
import {
  applyLocation,
  createRecordingSession,
  finishRecording,
  pauseRecording,
  resumeRecording,
  startRecording,
  type AutoPauseSettings,
  type LocationFix,
} from './recordingSession';

const T0 = Date.UTC(2026, 11, 22, 6, 0, 0);
const s = (seconds: number): number => T0 + seconds * 1000;
const clock = () => s(1000);
const userId = 'a7c0e5b2-0000-4000-8000-0000000000a1';
const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';
const settings: AutoPauseSettings = { isEnabled: true, ...AUTO_PAUSE_FALLBACK };

function fix(seconds: number, northSteps: number, speedMps = 3): LocationFix {
  return {
    recordedAt: s(seconds),
    lat: 18.4861 + northSteps * 0.0001,
    lon: -69.9312,
    altitudeM: 20,
    accuracyM: 5,
    speedMps,
  };
}

function startRun(store: RecordingStore, autoPause: AutoPauseSettings = settings): void {
  store.create(id, userId, startRecording(createRecordingSession(), s(0)), autoPause, s(0));
}

/**
 * A store where another writer (the open screen) acts right before this batch writes, `times`
 * times: `act` receives the real store and does its write.
 */
function withRival(
  store: RecordingStore,
  act: (inner: RecordingStore) => void,
  times = 1,
): RecordingStore {
  let left = times;
  const rivalFirst = () => {
    if (left > 0) {
      left -= 1;
      act(store);
    }
  };
  return {
    ...store,
    appendPoint(...args) {
      rivalFirst();
      return store.appendPoint(...args);
    },
    saveSession(...args) {
      rivalFirst();
      return store.saveSession(...args);
    },
  };
}

/** The screen stores the same session again: only the version moves. */
function touch(inner: RecordingStore): void {
  const current = inner.get(id)!;
  inner.saveSession(id, current.session, current.version, s(500));
}

const stores: [string, () => RecordingStore][] = [
  ['memory', createMemoryRecordingStore],
  ['SQLite', () => createSqliteRecordingStore(openNodeSqliteDriver(':memory:'))],
];

describe.each(stores)('processLocationBatch on the %s store (CTZ-33)', (_name, createStore) => {
  let store: RecordingStore;

  beforeEach(() => {
    store = createStore();
  });

  it('reports a missing run and writes nothing', () => {
    expect(processLocationBatch(store, id, [fix(2, 1)], clock)).toEqual({
      kind: 'no_recording',
      stored: 0,
      discarded: 0,
    });
  });

  it('ignores the fixes of a run that never started', () => {
    store.create(id, userId, createRecordingSession(), settings, s(0));
    expect(processLocationBatch(store, id, [fix(2, 1)], clock)).toMatchObject({
      kind: 'not_recording',
      state: 'idle',
    });
    expect(store.listPoints(id)).toEqual([]);
    expect(store.get(id)!.version).toBe(0);
  });

  it('ignores the fixes of a finished run', () => {
    startRun(store);
    store.saveSession(id, finishRecording(store.get(id)!.session, s(10)), 0, s(10));
    expect(processLocationBatch(store, id, [fix(12, 1)], clock)).toMatchObject({
      kind: 'not_recording',
      state: 'finished',
    });
    expect(store.listPoints(id)).toEqual([]);
    expect(store.get(id)!.version).toBe(1);
  });

  it('stores every fix of a batch in time order, with one version per write', () => {
    startRun(store);
    const result = processLocationBatch(store, id, [fix(6, 3), fix(2, 1), fix(4, 2)], clock);

    expect(result).toEqual({ kind: 'processed', version: 3, stored: 3, discarded: 0 });
    expect(store.listPoints(id).map((point) => [point.seq, point.recordedAt])).toEqual([
      [0, s(2)],
      [1, s(4)],
      [2, s(6)],
    ]);
    expect(store.get(id)).toMatchObject({ version: 3, updatedAt: clock() });
    expect(store.get(id)!.session.distanceM).toBeGreaterThan(0);
  });

  it('discards a batch delivered twice', () => {
    startRun(store);
    const batch = [fix(2, 1), fix(4, 2)];
    processLocationBatch(store, id, batch, clock);

    expect(processLocationBatch(store, id, batch, clock)).toEqual({
      kind: 'processed',
      version: 2,
      stored: 0,
      discarded: 2,
    });
    expect(store.listPoints(id)).toHaveLength(2);
  });

  it('discards cached fixes from before the start or the resume, so points never go back', () => {
    startRun(store);
    processLocationBatch(store, id, [fix(-5, 0), fix(2, 1), fix(4, 2)], clock);
    let run = store.get(id)!;
    store.saveSession(id, pauseRecording(run.session, s(6)), run.version, s(6));
    run = store.get(id)!;
    store.saveSession(id, resumeRecording(run.session, s(60)), run.version, s(60));

    const late = [fix(3, 1), fix(4, 2), fix(30, 3), fix(62, 4)];
    expect(processLocationBatch(store, id, late, clock)).toMatchObject({
      kind: 'processed',
      stored: 1,
      discarded: 3,
    });
    expect(store.listPoints(id).map((point) => [point.segment, point.recordedAt])).toEqual([
      [0, s(2)],
      [0, s(4)],
      [1, s(62)],
    ]);
  });

  it('uses the auto-pause settings the run stored, not the fallback', () => {
    // Stopped below 5 m/s for 3 s pauses; only above 10 m/s resumes.
    startRun(store, { isEnabled: true, pauseSpeedMps: 5, pauseDelayS: 3, resumeSpeedMps: 10 });
    const result = processLocationBatch(store, id, [fix(2, 1), fix(4, 2), fix(6, 3)], clock);

    expect(result).toMatchObject({ kind: 'processed', stored: 2, version: 3 });
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
    expect(store.get(id)!.session.lastFixWhilePaused?.recordedAt).toBe(s(6));
  });

  it('writes nothing while the runner paused by hand', () => {
    startRun(store);
    store.saveSession(id, pauseRecording(store.get(id)!.session, s(1)), 0, s(1));

    expect(processLocationBatch(store, id, [fix(2, 1), fix(4, 2)], clock)).toEqual({
      kind: 'processed',
      version: 1,
      stored: 0,
      discarded: 0,
    });
    expect(store.listPoints(id)).toEqual([]);
  });

  it('reads the run again and retries once when another writer moved the version', () => {
    startRun(store);
    const rival = withRival(store, touch);

    expect(processLocationBatch(rival, id, [fix(2, 1), fix(4, 2)], clock)).toEqual({
      kind: 'processed',
      version: 3,
      stored: 2,
      discarded: 0,
    });
    expect(store.listPoints(id).map((point) => point.seq)).toEqual([0, 1]);
  });

  it('discards the fix on retry when the other writer already stored it', () => {
    startRun(store);
    const rival = withRival(store, (inner) => {
      const current = inner.get(id)!;
      const result = applyLocation(current.session, fix(2, 1), settings);
      inner.appendPoint(id, result.point!, result.session, current.version, s(2));
    });

    expect(processLocationBatch(rival, id, [fix(2, 1), fix(4, 2)], clock)).toEqual({
      kind: 'processed',
      version: 2,
      stored: 1,
      discarded: 1,
    });
    expect(store.listPoints(id).map((point) => point.recordedAt)).toEqual([s(2), s(4)]);
  });

  it('fails with stale when the retry is stale too, keeping what was stored', () => {
    startRun(store);
    processLocationBatch(store, id, [fix(2, 1)], clock);
    const rival = withRival(store, touch, 2);

    const result = processLocationBatch(rival, id, [fix(4, 2)], clock);
    expect(result).toMatchObject({ kind: 'failed', stored: 0, discarded: 0 });
    const error = (result as { error: unknown }).error;
    expect(error).toBeInstanceOf(RecordingStoreError);
    expect((error as RecordingStoreError).code).toBe('stale');
    expect(store.listPoints(id)).toHaveLength(1);
  });

  it('stops when another writer finished the run in the middle of the batch', () => {
    startRun(store);
    const rival = withRival(store, (inner) => {
      const current = inner.get(id)!;
      inner.saveSession(id, finishRecording(current.session, s(3)), current.version, s(3));
    });

    expect(processLocationBatch(rival, id, [fix(4, 2), fix(6, 3)], clock)).toEqual({
      kind: 'not_recording',
      state: 'finished',
      stored: 0,
      discarded: 0,
    });
    expect(store.listPoints(id)).toEqual([]);
  });

  it('returns a database error instead of throwing it, and counts what was stored', () => {
    startRun(store);
    let reads = 0;
    const broken: RecordingStore = {
      ...store,
      get(clientId) {
        reads += 1;
        if (reads > 1) {
          throw new RecordingDatabaseError('cannot read', 'unreadable_session');
        }
        return store.get(clientId);
      },
    };
    // The rival writes on the real store; the batch's retry then reads a damaged run.
    const rival = withRival(broken, () => touch(store));

    const result = processLocationBatch(rival, id, [fix(2, 1)], clock);
    expect(reads).toBe(2);
    expect(result).toMatchObject({ kind: 'failed', stored: 0 });
    const error = (result as { error: unknown }).error;
    expect(error).toBeInstanceOf(RecordingDatabaseError);
    expect((error as RecordingDatabaseError).code).toBe('unreadable_session');
  });

  it('returns a database error raised by the first read', () => {
    const broken: RecordingStore = {
      ...store,
      get() {
        throw new RecordingDatabaseError('cannot read', 'inconsistent_points');
      },
    };
    const result = processLocationBatch(broken, id, [fix(2, 1)], clock);
    expect(result).toMatchObject({ kind: 'failed', stored: 0, discarded: 0 });
    expect((result as { error: unknown }).error).toBeInstanceOf(RecordingDatabaseError);
  });
});

describe('processLocationBatch on a damaged SQLite database (CTZ-33)', () => {
  it('returns the RecordingDatabaseError of an unreadable session and deletes nothing', () => {
    const driver = openNodeSqliteDriver(':memory:');
    const store = createSqliteRecordingStore(driver);
    startRun(store);
    driver.run("UPDATE recording SET session_json = '{not json' WHERE client_id = ?", [id]);

    const result = processLocationBatch(store, id, [fix(2, 1)], clock);
    expect(result).toMatchObject({ kind: 'failed', stored: 0 });
    expect((result as { error: unknown }).error).toBeInstanceOf(RecordingDatabaseError);
    expect(driver.get('SELECT COUNT(*) AS n FROM recording')).toEqual({ n: 1 });
    driver.close();
  });
});
