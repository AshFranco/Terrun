import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';

import { processLocationBatch } from './locationBatch';
import {
  createRecordingSession,
  interruptRecording,
  pauseRecording,
  resumeRecording,
  startRecording,
} from './recordingSession';
import { deriveRunView } from './recordingView';
import { at, autoPause, fixAt, permission, runnerId } from './testing/recordingFixtures';

const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';

function storeWithRun(): RecordingStore {
  const store = createMemoryRecordingStore();
  store.create(id, runnerId, startRecording(createRecordingSession(), at(0)), autoPause, at(0));
  return store;
}

describe('P-08 view from stored data (CTZ-33)', () => {
  it('without a run, follows the location permission (states 1 and 6)', () => {
    expect(deriveRunView(null, permission('checking'), at(0)).kind).toBe('checking');
    expect(deriveRunView(null, permission('granted'), at(0)).kind).toBe('ready');
    expect(deriveRunView(null, permission('denied'), at(0)).kind).toBe('noPermission');
    expect(deriveRunView(null, permission('undetermined'), at(0)).kind).toBe('noPermission');
    expect(deriveRunView(null, permission('services_disabled'), at(0)).kind).toBe(
      'servicesDisabled',
    );
    expect(deriveRunView(null, permission('granted'), at(0)).metrics).toEqual({
      distanceM: 0,
      movingTimeS: 0,
      avgPaceSPerKm: null,
    });
  });

  it('is searching from Start to the first point, even past the auto-pause delay (state 5)', () => {
    const store = storeWithRun();

    const view = deriveRunView(store.get(id), permission('granted'), at(30));

    expect(view).toMatchObject({ kind: 'searching', clientId: id });
    expect(view.metrics.movingTimeS).toBe(30);
  });

  it('is recording once a point is stored, with live metrics (state 2)', () => {
    const store = storeWithRun();
    processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1), fixAt(10, 2)], () => at(10));

    const view = deriveRunView(store.get(id), permission('granted'), at(11));

    expect(view.kind).toBe('recording');
    expect(view.metrics.distanceM).toBeGreaterThan(20);
    expect(view.metrics.avgPaceSPerKm).not.toBeNull();
  });

  it('searches again after Resume until the new segment has a point (#313, 1/1)', () => {
    const store = storeWithRun();
    processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));
    const run = store.get(id)!;
    const resumed = resumeRecording(interruptRecording(run.session), at(100));
    store.saveSession(id, resumed, run.version, at(100));

    expect(deriveRunView(store.get(id), permission('granted'), at(130)).kind).toBe('searching');

    processLocationBatch(store, id, [fixAt(131, 2)], () => at(131));
    expect(deriveRunView(store.get(id), permission('granted'), at(131)).kind).toBe('recording');
  });

  it('searches again when the phone GPS is turned off mid-run', () => {
    const store = storeWithRun();
    processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));

    expect(deriveRunView(store.get(id), permission('services_disabled'), at(7)).kind).toBe(
      'searching',
    );
  });

  it('shows the automatic pause before the task stores it, without counting the wait (state 4)', () => {
    const store = storeWithRun();
    processLocationBatch(store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));

    const view = deriveRunView(store.get(id), permission('granted'), at(40));

    expect(store.get(id)!.session.state).toBe('recording');
    expect(view.kind).toBe('autoPaused');
    expect(view.metrics.movingTimeS).toBe(6);
  });

  it('tells a manual pause from a recovered run (states 3 and 7)', () => {
    const store = storeWithRun();
    const run = store.get(id)!;
    store.saveSession(id, pauseRecording(run.session, at(5)), run.version, at(5));
    expect(deriveRunView(store.get(id), permission('granted'), at(9)).kind).toBe('paused');

    const paused = store.get(id)!;
    store.saveSession(id, interruptRecording(paused.session), paused.version, at(9));
    expect(deriveRunView(store.get(id), permission('granted'), at(9)).kind).toBe('recovered');
  });
});
