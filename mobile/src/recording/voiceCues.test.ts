import type * as Location from 'expo-location';

import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';

import { startRun, type RecordingActionDependencies } from './recordingActions';
import { haversineDistanceM, pauseRecording, resumeRecording } from './recordingSession';
import { createRecordingTaskHandler } from './recordingTask';
import { createRuntimeOrigin } from './runtimeOrigin';
import { speakVoiceCue } from './voiceCueSpeaker';
import {
  intervalPaceSPerKm,
  passedMarkM,
  speakDuration,
  toVoiceCueIntervalM,
  voiceCueText,
  type VoiceCue,
} from './voiceCues';

const mockSpeak = jest.fn();

jest.mock('expo-speech', () => ({ speak: (...args: unknown[]) => mockSpeak(...args) }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  ActivityType: { Fitness: 3 },
}));

const T0 = Date.UTC(2026, 11, 31, 6, 0, 0);
const runnerId = 'runner-1';
const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';
const autoPause = { isEnabled: false, pauseSpeedMps: 0.5, pauseDelayS: 10, resumeSpeedMps: 1 };
/** One degree of latitude in the session's sphere, to place points at exact distances. */
const DEGREE_M = haversineDistanceM({ lat: 0, lon: 0 }, { lat: 1, lon: 0 });

/** A fix `metres` north of the start, `seconds` after it. */
function location(seconds: number, metres: number): Location.LocationObject {
  return {
    timestamp: T0 + seconds * 1000,
    coords: {
      latitude: metres / DEGREE_M,
      longitude: -69.9,
      altitude: null,
      accuracy: 5,
      altitudeAccuracy: null,
      heading: null,
      speed: 3,
    },
  };
}

async function startedStore(voiceCueIntervalM: number | null): Promise<RecordingStore> {
  const store = createMemoryRecordingStore();
  const dependencies: RecordingActionDependencies = {
    store,
    location: { start: async () => {}, stop: async () => {}, isRunning: async () => true },
    newClientId: () => id,
    now: () => T0,
    isAppActive: () => true,
    runtime: createRuntimeOrigin(T0),
    recoveryMaxGapS: 60,
  };
  await startRun(dependencies, runnerId, autoPause, voiceCueIntervalM);
  return store;
}

/** A task like the app's, as a new runtime of the phone that says cues into `cues`. */
function task(store: RecordingStore, cues: VoiceCue[]) {
  const handler = createRecordingTaskHandler({
    openStore: () => store,
    onOutcome: () => {},
    runtime: createRuntimeOrigin(T0),
    isAppActive: () => false,
    recoveryMaxGapS: 60,
    speakCue: (cue) => cues.push(cue),
  });
  return (...locations: Location.LocationObject[]) => handler({ data: { locations }, error: null });
}

describe('voice cues in the location task (CTZ-78, RF-15)', () => {
  beforeEach(() => mockSpeak.mockReset());

  it('says one cue per kilometre with the time and the pace of that kilometre', async () => {
    const store = await startedStore(1000);
    const cues: VoiceCue[] = [];
    const send = task(store, cues);
    // First kilometre at 300 s/km and the second at 360 s/km, in points of 50 m
    for (let step = 0; step <= 42; step += 1) {
      const metres = step * 50 + 1;
      send(location(metres <= 1001 ? metres * 0.3 : 300.3 + (metres - 1001) * 0.36, metres));
    }

    expect(cues.map((cue) => cue.distanceM)).toEqual([1000, 2000]);
    expect(cues[0]!.intervalPaceSPerKm).toBeCloseTo(300, 0);
    expect(cues[1]!.intervalPaceSPerKm).toBeCloseTo(360, 0);
    expect(cues[1]!.movingTimeS).toBeGreaterThanOrEqual(660);
    expect(cues[1]!.movingTimeS).toBeLessThan(680);
  });

  it('does not repeat a cue when Android restarts the process', async () => {
    const store = await startedStore(1000);
    const cues: VoiceCue[] = [];
    task(store, cues)(location(0, 0), location(150, 500), location(303, 1010));
    task(store, cues)(location(306, 1020), location(309, 1030));

    expect(cues).toHaveLength(1);
  });

  it('says only the last mark when one batch passes several', async () => {
    const store = await startedStore(1000);
    const cues: VoiceCue[] = [];
    task(store, cues)(location(0, 0), location(400, 1200), location(1100, 3300));

    expect(cues.map((cue) => cue.distanceM)).toEqual([3000]);
  });

  it('says nothing with the cues off', async () => {
    const store = await startedStore(null);
    const cues: VoiceCue[] = [];
    task(store, cues)(location(0, 0), location(600, 2100));

    expect(store.get(id)!.session.voiceCueIntervalM).toBeUndefined();
    expect(cues).toEqual([]);
  });

  it('keeps every point when the voice fails', async () => {
    const store = await startedStore(1000);
    const handler = createRecordingTaskHandler({
      openStore: () => store,
      onOutcome: () => {},
      runtime: createRuntimeOrigin(T0),
      isAppActive: () => false,
      recoveryMaxGapS: 60,
      speakCue: () => {
        throw new Error('no voice');
      },
    });

    expect(() =>
      handler({ data: { locations: [location(0, 0), location(330, 1100)] }, error: null }),
    ).not.toThrow();
    expect(store.listPoints(id)).toHaveLength(2);
  });

  it('leaves the metres and seconds of a pause out of the pace', async () => {
    const store = await startedStore(1000);
    const cues: VoiceCue[] = [];
    const send = task(store, cues);
    send(location(0, 0), location(150, 500));
    let run = store.get(id)!;
    store.saveSession(id, pauseRecording(run.session, T0 + 150_000), run.version, T0 + 150_000);
    run = store.get(id)!;
    store.saveSession(id, resumeRecording(run.session, T0 + 750_000), run.version, T0 + 750_000);
    // 300 m further on without recording, and then the other 500 m
    send(location(750, 800), location(900, 1300.5));

    expect(cues).toHaveLength(1);
    expect(cues[0]!.movingTimeS).toBe(300);
    expect(cues[0]!.intervalPaceSPerKm).toBeCloseTo(300, 0);
  });
});

describe('voice cue text and rules (CTZ-78)', () => {
  it('reads the interval from the preferences', () => {
    expect(toVoiceCueIntervalM({ isVoiceCuesEnabled: true, voiceCueIntervalKm: 1 })).toBe(1000);
    expect(toVoiceCueIntervalM({ isVoiceCuesEnabled: true, voiceCueIntervalKm: 0.5 })).toBe(500);
    expect(toVoiceCueIntervalM({ isVoiceCuesEnabled: false, voiceCueIntervalKm: 1 })).toBeNull();
    expect(toVoiceCueIntervalM({ isVoiceCuesEnabled: true, voiceCueIntervalKm: 0 })).toBeNull();
    expect(toVoiceCueIntervalM(undefined)).toBeNull();
  });

  it('finds the mark between two distances', () => {
    expect(passedMarkM(990, 999.9, 1000)).toBeNull();
    expect(passedMarkM(990, 1000, 1000)).toBe(1000);
    expect(passedMarkM(1000, 1010, 1000)).toBeNull();
    expect(passedMarkM(0, 5000, undefined)).toBeNull();
  });

  it('has no pace without enough points', () => {
    expect(intervalPaceSPerKm([], 1000, 1000)).toBeNull();
  });

  it('speaks durations in words, without zero parts', () => {
    expect(speakDuration(0)).toBe('0 segundos');
    expect(speakDuration(61)).toBe('1 minuto y 1 segundo');
    expect(speakDuration(300)).toBe('5 minutos');
    expect(speakDuration(3725)).toBe('1 hora, 2 minutos y 5 segundos');
  });

  it('builds the sentence and says it in Spanish', () => {
    const cue: VoiceCue = { distanceM: 1000, movingTimeS: 365, intervalPaceSPerKm: 365 };
    expect(voiceCueText(cue)).toBe(
      '1 kilómetro. Tiempo: 6 minutos y 5 segundos. Ritmo del último tramo: 6 minutos y 5 segundos por kilómetro.',
    );
    expect(voiceCueText({ ...cue, distanceM: 1500, intervalPaceSPerKm: null })).toBe(
      '1.5 kilómetros. Tiempo: 6 minutos y 5 segundos.',
    );
    speakVoiceCue(cue);
    expect(mockSpeak).toHaveBeenCalledWith(voiceCueText(cue), { language: 'es' });
  });
});
