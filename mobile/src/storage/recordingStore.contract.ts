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
  startRecording,
  type AutoPauseSettings,
  type LocationFix,
  type RecordingSession,
} from '@/recording/recordingSession';
import { AUTO_PAUSE_FALLBACK } from '@/recording/autoPauseFallback';

import { RecordingStoreError, type RecordingStore } from './recordingStore';

const T0 = Date.UTC(2026, 11, 14, 6, 0, 0);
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

/** Records fixes the way the location task will: each point is stored as soon as it arrives. */
function record(
  store: RecordingStore,
  clientId: string,
  session: RecordingSession,
  fixes: LocationFix[],
): RecordingSession {
  let current = session;
  for (const next of fixes) {
    const result = applyLocation(current, next, settings);
    current = result.session;
    if (result.point) {
      store.appendPoint(clientId, result.point, current, next.recordedAt);
    } else {
      store.saveSession(clientId, current, next.recordedAt);
    }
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
      store.create(id, session, s(0));
      expect(store.get(id)).toEqual({ clientId: id, session, updatedAt: s(0) });
      expect(store.get('unknown')).toBeNull();
    });

    it('rejects a second session with the same clientId', () => {
      const session = startRecording(createRecordingSession(), s(0));
      store.create(id, session, s(0));
      expectStoreError(() => store.create(id, session, s(1)), 'already_exists');
    });

    it('stores every point with the session it produced, in seq order', () => {
      store.create(id, startRecording(createRecordingSession(), s(0)), s(0));
      const session = record(store, id, store.get(id)!.session, [fix(2, 1), fix(4, 2), fix(6, 3)]);

      expect(store.listPoints(id).map((point) => point.seq)).toEqual([0, 1, 2]);
      expect(store.listPoints(id)[2]).toMatchObject({ lat: fix(6, 3).lat, segment: 0 });
      expect(store.get(id)).toMatchObject({ session, updatedAt: s(6) });
    });

    it('rejects a point that is not the next in sequence', () => {
      store.create(id, startRecording(createRecordingSession(), s(0)), s(0));
      const { session, point } = applyLocation(store.get(id)!.session, fix(2, 1), settings);
      expectStoreError(
        () => store.appendPoint(id, { ...point!, seq: 5 }, session, s(2)),
        'out_of_order',
      );
      expect(store.listPoints(id)).toEqual([]);
    });

    it('rejects writes to an unknown or finished session', () => {
      const session = startRecording(createRecordingSession(), s(0));
      expectStoreError(() => store.saveSession(id, session, s(1)), 'not_found');

      store.create(id, session, s(0));
      store.saveSession(id, finishRecording(session, s(10)), s(10));
      expectStoreError(() => store.saveSession(id, session, s(11)), 'finished');
    });

    it('keeps its own copies: later changes to the caller objects are not stored', () => {
      const session = startRecording(createRecordingSession(), s(0));
      store.create(id, session, s(0));
      (session as { distanceM: number }).distanceM = 999;
      expect(store.get(id)!.session.distanceM).toBe(0);

      const read = store.get(id)!;
      (read.session as { distanceM: number }).distanceM = 555;
      expect(store.get(id)!.session.distanceM).toBe(0);
    });

    it('finds the session a forced close left recording or paused, and only that one', () => {
      expect(store.findUnfinished()).toBeNull();

      const done = 'f0000000-0000-4000-8000-000000000001';
      store.create(done, startRecording(createRecordingSession(), s(0)), s(0));
      store.saveSession(done, finishRecording(store.get(done)!.session, s(50)), s(50));
      expect(store.findUnfinished()).toBeNull();

      store.create(id, startRecording(createRecordingSession(), s(100)), s(100));
      store.saveSession(id, pauseRecording(store.get(id)!.session, s(130)), s(130));
      expect(store.findUnfinished()?.clientId).toBe(id);
    });

    it('rebuilds a run after a forced close without losing points', () => {
      store.create(id, startRecording(createRecordingSession(), s(0)), s(0));
      record(store, id, store.get(id)!.session, [fix(2, 1), fix(4, 2), fix(6, 3), fix(8, 4)]);
      // The app dies here: only the store survives.

      const pending = store.findUnfinished()!;
      const recovered = interruptRecording(pending.session);
      expect(recovered).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
      expect(liveMetrics(recovered, s(3600)).movingTimeS).toBe(8);
      expect(store.listPoints(pending.clientId)).toHaveLength(4);
    });

    it('removes a session and its points', () => {
      store.create(id, startRecording(createRecordingSession(), s(0)), s(0));
      record(store, id, store.get(id)!.session, [fix(2, 1)]);
      store.remove(id);
      expect(store.get(id)).toBeNull();
      expect(store.listPoints(id)).toEqual([]);
    });
  });
}
