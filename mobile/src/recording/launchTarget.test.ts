import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';

import { resolveLaunchTarget } from './launchTarget';
import {
  createRecordingSession,
  finishRecording,
  interruptRecording,
  pauseRecording,
  startRecording,
  type RecordingSession,
} from './recordingSession';
import { at, autoPause, runnerId } from './testing/recordingFixtures';

const otherRunnerId = 'a7c0e5b2-0000-4000-8000-0000000000b2';

const recording = (): RecordingSession => startRecording(createRecordingSession(), at(0));

function storeWith(session: RecordingSession, userId = runnerId): RecordingStore {
  const store = createMemoryRecordingStore();
  store.create('run-1', userId, session, autoPause, at(0));
  return store;
}

describe('resolveLaunchTarget (D-93 (d)(2), Diana, #247, 29/12)', () => {
  it('opens «Grabar» with a run recording', () => {
    expect(resolveLaunchTarget(() => storeWith(recording()), runnerId)).toBe('/(tabs)/record');
  });

  it('opens «Grabar» with a run the runner paused', () => {
    const session = pauseRecording(recording(), at(10));
    expect(session.pauseReason).toBe('manual');
    expect(resolveLaunchTarget(() => storeWith(session), runnerId)).toBe('/(tabs)/record');
  });

  it('opens «Grabar» with a run in auto-pause', () => {
    const session: RecordingSession = {
      ...pauseRecording(recording(), at(10)),
      pauseReason: 'auto',
    };
    expect(resolveLaunchTarget(() => storeWith(session), runnerId)).toBe('/(tabs)/record');
  });

  it('opens «Grabar» with an interrupted run', () => {
    const session = interruptRecording(recording());
    expect(session.pauseReason).toBe('interrupted');
    expect(resolveLaunchTarget(() => storeWith(session), runnerId)).toBe('/(tabs)/record');
  });

  it('opens «Mapa» with no run', () => {
    expect(resolveLaunchTarget(createMemoryRecordingStore, runnerId)).toBe('/(tabs)/map');
  });

  it('opens «Mapa» with a finished run still waiting to upload', () => {
    const session = finishRecording(recording(), at(60));
    expect(session.state).toBe('finished');
    expect(resolveLaunchTarget(() => storeWith(session), runnerId)).toBe('/(tabs)/map');
  });

  it("opens «Mapa» with another runner's unfinished run", () => {
    expect(resolveLaunchTarget(() => storeWith(recording(), otherRunnerId), runnerId)).toBe(
      '/(tabs)/map',
    );
  });

  it('opens «Mapa» without a signed-in runner, and does not open the store', () => {
    const openStore = jest.fn(() => storeWith(recording()));
    expect(resolveLaunchTarget(openStore, null)).toBe('/(tabs)/map');
    expect(openStore).not.toHaveBeenCalled();
  });

  it('opens «Mapa», as today, when the store cannot open', () => {
    const openStore = (): RecordingStore => {
      throw new Error('database could not open');
    };
    expect(resolveLaunchTarget(openStore, runnerId)).toBe('/(tabs)/map');
  });

  it('opens «Mapa», as today, when reading the run fails', () => {
    const store = storeWith(recording());
    store.findUnfinished = () => {
      throw new Error('disk I/O error');
    };
    expect(resolveLaunchTarget(() => store, runnerId)).toBe('/(tabs)/map');
  });
});
