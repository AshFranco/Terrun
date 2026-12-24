/**
 * Contract every `RecordingStore` must meet. Each implementation calls this from its own test
 * file with a factory that returns an empty store: today the in-memory one, later the SQLite one.
 */
import {
  applyLocation,
  createRecordingSession,
  finishRecording,
  interruptRecording,
  liveMetrics,
  pauseRecording,
  resumeRecording,
  startRecording,
  type AutoPauseSettings,
  type LocationFix,
  type RecordingSession,
} from '@/recording/recordingSession';
import { AUTO_PAUSE_FALLBACK } from '@/recording/autoPauseFallback';

import { RecordingStoreError, type RecordingStore } from './recordingStore';

const T0 = Date.UTC(2026, 11, 14, 6, 0, 0);
const userId = 'a7c0e5b2-0000-4000-8000-0000000000a1';
const s = (seconds: number): number => T0 + seconds * 1000;

const settings: AutoPauseSettings = { isEnabled: true, ...AUTO_PAUSE_FALLBACK };

function fix(seconds: number, northSteps: number): LocationFix {
  return {
    recordedAt: s(seconds),
    lat: 18.4861 + northSteps * 0.0001,
    lon: -69.9312,
    altitudeM: 20,
    accuracyM: 5,
    speedMps: 3,
  };
}

/**
 * Records fixes the way the location task will: it starts from what is stored, stores each point
 * as soon as it arrives and carries the version every write returns.
 */
function record(store: RecordingStore, clientId: string, fixes: LocationFix[]): RecordingSession {
  const stored = store.get(clientId)!;
  let current = stored.session;
  let version = stored.version;
  for (const next of fixes) {
    const result = applyLocation(current, next, settings);
    current = result.session;
    version = result.point
      ? store.appendPoint(clientId, result.point, current, version, next.recordedAt)
      : store.saveSession(clientId, current, version, next.recordedAt);
  }
  return current;
}

function expectStoreError(action: () => void, code: RecordingStoreError['code']): void {
  let caught: unknown = null;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RecordingStoreError);
  expect((caught as RecordingStoreError).code).toBe(code);
}

export function describeRecordingStoreContract(
  name: string,
  createStore: () => RecordingStore,
): void {
  describe(`RecordingStore contract: ${name}`, () => {
    const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';
    let store: RecordingStore;

    beforeEach(() => {
      store = createStore();
    });

    it('stores a new session and reads it back', () => {
      const session = startRecording(createRecordingSession(), s(0));
      store.create(id, userId, session, settings, s(0));
      expect(store.get(id)).toEqual({
        clientId: id,
        userId,
        session,
        autoPause: settings,
        updatedAt: s(0),
        version: 0,
      });
      expect(store.get('unknown')).toBeNull();
    });

    it('stores the auto-pause settings of the run and returns them on every read', () => {
      // Values that differ from the fallback, with auto-pause turned off by the runner.
      const autoPause: AutoPauseSettings = {
        isEnabled: false,
        pauseSpeedMps: 0.8,
        pauseDelayS: 15,
        resumeSpeedMps: 1.4,
      };
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), autoPause, s(0));

      expect(store.get(id)!.autoPause).toEqual(autoPause);
      expect(store.findUnfinished(userId)!.autoPause).toEqual(autoPause);
    });

    it('keeps the auto-pause settings unchanged while points and state changes are stored', () => {
      const autoPause: AutoPauseSettings = { ...settings, pauseDelayS: 20 };
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), autoPause, s(0));
      const session = record(store, id, [fix(2, 1), fix(4, 2)]);
      store.saveSession(id, pauseRecording(session, s(5)), 2, s(5));

      expect(store.get(id)).toMatchObject({ autoPause, version: 3 });
      expect(store.findUnfinished(userId)!.autoPause).toEqual(autoPause);
    });

    it('rejects a second session with the same clientId', () => {
      const session = startRecording(createRecordingSession(), s(0));
      store.create(id, userId, session, settings, s(0));
      expectStoreError(() => store.create(id, userId, session, settings, s(1)), 'already_exists');
    });

    it('stores every point with the session it produced, in seq order', () => {
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      const session = record(store, id, [fix(2, 1), fix(4, 2), fix(6, 3)]);

      expect(store.listPoints(id).map((point) => point.seq)).toEqual([0, 1, 2]);
      expect(store.listPoints(id)[2]).toMatchObject({ lat: fix(6, 3).lat, segment: 0 });
      expect(store.get(id)).toMatchObject({ session, updatedAt: s(6), version: 3 });
    });

    it('rejects a point that is not the next in sequence', () => {
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      const { session, point } = applyLocation(store.get(id)!.session, fix(2, 1), settings);
      expectStoreError(
        () => store.appendPoint(id, { ...point!, seq: 5 }, session, 0, s(2)),
        'out_of_order',
      );
      expect(store.listPoints(id)).toEqual([]);
      expect(store.get(id)!.version).toBe(0);
    });

    it('rejects writes to an unknown or finished session', () => {
      const session = startRecording(createRecordingSession(), s(0));
      expectStoreError(() => store.saveSession(id, session, 0, s(1)), 'not_found');

      store.create(id, userId, session, settings, s(0));
      store.saveSession(id, finishRecording(session, s(10)), 0, s(10));
      expectStoreError(() => store.saveSession(id, session, 1, s(11)), 'finished');
    });

    it('returns the next version on every write and exposes it on read', () => {
      const started = startRecording(createRecordingSession(), s(0));
      store.create(id, userId, started, settings, s(0));
      expect(store.get(id)!.version).toBe(0);

      const paused = pauseRecording(started, s(5));
      expect(store.saveSession(id, paused, 0, s(5))).toBe(1);
      const resumed = resumeRecording(paused, s(6));
      expect(store.saveSession(id, resumed, 1, s(6))).toBe(2);
      const { session, point } = applyLocation(resumed, fix(8, 1), settings);
      expect(store.appendPoint(id, point!, session, 2, s(8))).toBe(3);

      expect(store.get(id)!.version).toBe(3);
      expect(store.findUnfinished(userId)!.version).toBe(3);
    });

    it('rejects a write with an outdated version as stale and stores nothing', () => {
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      // Two writers read the same version 0.
      const first = store.get(id)!;
      const second = store.get(id)!;

      const stored = applyLocation(first.session, fix(2, 1), settings);
      expect(store.appendPoint(id, stored.point!, stored.session, first.version, s(2))).toBe(1);

      const late = applyLocation(second.session, fix(3, 1), settings);
      expectStoreError(
        () => store.appendPoint(id, late.point!, late.session, second.version, s(3)),
        'stale',
      );
      expectStoreError(
        () => store.saveSession(id, pauseRecording(second.session, s(3)), second.version, s(3)),
        'stale',
      );
      expect(store.listPoints(id)).toHaveLength(1);
      expect(store.get(id)).toMatchObject({ session: stored.session, updatedAt: s(2), version: 1 });

      // A finished recording reports `finished`, not `stale`: there is nothing to retry.
      const current = store.get(id)!;
      store.saveSession(id, finishRecording(current.session, s(10)), current.version, s(10));
      expectStoreError(
        () => store.saveSession(id, second.session, second.version, s(11)),
        'finished',
      );
    });

    it('keeps its own copies: later changes to the caller objects are not stored', () => {
      const session = startRecording(createRecordingSession(), s(0));
      store.create(id, userId, session, settings, s(0));
      (session as { distanceM: number }).distanceM = 999;
      expect(store.get(id)!.session.distanceM).toBe(0);

      const read = store.get(id)!;
      (read.session as { distanceM: number }).distanceM = 555;
      expect(store.get(id)!.session.distanceM).toBe(0);

      const other = 'f0000000-0000-4000-8000-000000000002';
      store.create(
        other,
        userId,
        { ...session, distanceM: 0, lastFixWhilePaused: fix(1, 0) },
        settings,
        s(1),
      );
      const nested = store.get(other)!;
      (nested.session.lastFixWhilePaused as { lat: number }).lat = 0;
      expect(store.get(other)!.session.lastFixWhilePaused).toEqual(fix(1, 0));

      const third = 'f0000000-0000-4000-8000-000000000003';
      const autoPause: AutoPauseSettings = { ...settings };
      store.create(third, userId, session, autoPause, s(2));
      autoPause.pauseDelayS = 99;
      expect(store.get(third)!.autoPause).toEqual(settings);
      const readBack = store.get(third)!;
      readBack.autoPause.isEnabled = false;
      expect(store.get(third)!.autoPause).toEqual(settings);
    });

    it('finds the session a forced close left recording or paused, and only that one', () => {
      expect(store.findUnfinished(userId)).toBeNull();

      const done = 'f0000000-0000-4000-8000-000000000001';
      store.create(done, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      store.saveSession(done, finishRecording(store.get(done)!.session, s(50)), 0, s(50));
      expect(store.findUnfinished(userId)).toBeNull();

      store.create(id, userId, startRecording(createRecordingSession(), s(100)), settings, s(100));
      store.saveSession(id, pauseRecording(store.get(id)!.session, s(130)), 0, s(130));
      expect(store.findUnfinished(userId)?.clientId).toBe(id);
    });

    it('keeps the owner of the run and does not offer it to another account', () => {
      const other = 'a7c0e5b2-0000-4000-8000-0000000000b2';
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      record(store, id, [fix(2, 1)]);

      expect(store.get(id)!.userId).toBe(userId);
      expect(store.findUnfinished(userId)?.clientId).toBe(id);
      expect(store.findUnfinished(other)).toBeNull();
      // The location task keeps writing the run in progress, whoever is signed in.
      expect(store.findUnfinished(null)).toMatchObject({ clientId: id, userId });
    });

    it('rebuilds a run after a forced close without losing points', () => {
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      record(store, id, [fix(2, 1), fix(4, 2), fix(6, 3), fix(8, 4)]);
      // The app dies here: only the store survives.

      const pending = store.findUnfinished(userId)!;
      const recovered = interruptRecording(pending.session);
      expect(recovered).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
      expect(liveMetrics(recovered, s(3600)).movingTimeS).toBe(8);
      expect(store.listPoints(pending.clientId)).toHaveLength(4);
    });

    it('removes a session and its points', () => {
      store.create(id, userId, startRecording(createRecordingSession(), s(0)), settings, s(0));
      record(store, id, [fix(2, 1)]);
      store.remove(id);
      expect(store.get(id)).toBeNull();
      expect(store.listPoints(id)).toEqual([]);
    });
  });
}
