import type * as Location from 'expo-location';

import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import { RecordingDatabaseError } from '@/storage/recordingSchema';
import type { RecordingStore } from '@/storage/recordingStore';

import { AUTO_PAUSE_FALLBACK } from './autoPauseFallback';
import { createRecordingSession, startRecording } from './recordingSession';
import {
  buildRecordingLocationOptions,
  createRecordingTaskHandler,
  RECORDING_TASK,
  registerRecordingTask,
  toLocationFix,
  type RecordingTaskOutcome,
} from './recordingTask';
import { createRuntimeOrigin } from './runtimeOrigin';

const mockDefineTask = jest.fn();

jest.mock('expo-task-manager', () => ({
  defineTask: (...args: unknown[]) => mockDefineTask(...args),
}));
jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  ActivityType: { Fitness: 3 },
}));

const T0 = Date.UTC(2026, 11, 22, 6, 0, 0);
const s = (seconds: number): number => T0 + seconds * 1000;
const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';

function location(seconds: number, northSteps: number): Location.LocationObject {
  return {
    timestamp: s(seconds),
    coords: {
      latitude: 18.4861 + northSteps * 0.0001,
      longitude: -69.9312,
      altitude: 20,
      accuracy: 5,
      altitudeAccuracy: null,
      heading: null,
      speed: 3,
    },
  };
}

function startedStore(): RecordingStore {
  const store = createMemoryRecordingStore();
  store.create(
    id,
    'a7c0e5b2-0000-4000-8000-0000000000a1',
    startRecording(createRecordingSession(), s(0)),
    { isEnabled: true, ...AUTO_PAUSE_FALLBACK },
    s(0),
  );
  return store;
}

describe('recording location task (CTZ-33)', () => {
  it('asks for the LLD §5.1 updates with a fixed notification and no brand name', () => {
    expect(buildRecordingLocationOptions()).toEqual({
      accuracy: 6,
      timeInterval: 2000,
      distanceInterval: 5,
      pausesUpdatesAutomatically: false,
      activityType: 3,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Grabando carrera',
        notificationBody: 'Tu recorrido se está guardando.',
        killServiceOnDestroy: false,
      },
    });
  });

  it('converts an OS location into a fix, keeping unknown values as null', () => {
    const unknown = location(2, 1);
    unknown.coords = { ...unknown.coords, altitude: null, accuracy: null, speed: null };
    expect(toLocationFix(unknown)).toEqual({
      recordedAt: s(2),
      lat: unknown.coords.latitude,
      lon: -69.9312,
      altitudeM: null,
      accuracyM: null,
      speedMps: null,
    });
  });

  it('keeps a negative speed or accuracy as unknown, because the API rejects it', () => {
    const negative = location(2, 1);
    negative.coords = { ...negative.coords, accuracy: -1, speed: -1 };
    expect(toLocationFix(negative)).toMatchObject({ accuracyM: null, speedMps: null });
    expect(toLocationFix({ ...negative, coords: { ...negative.coords, speed: 0 } }).speedMps).toBe(
      0,
    );
  });

  it('stores a batch in the unfinished run and reports it', () => {
    const store = startedStore();
    const outcomes: RecordingTaskOutcome[] = [];
    const handle = createRecordingTaskHandler({
      runtime: createRuntimeOrigin(s(0)),
      isAppActive: () => true,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      openStore: () => store,
      onOutcome: (outcome) => outcomes.push(outcome),
      now: () => s(100),
    });

    handle({ data: { locations: [location(2, 1), location(4, 2)] }, error: null });

    expect(outcomes).toEqual([
      {
        kind: 'batch',
        clientId: id,
        result: { kind: 'processed', version: 2, stored: 2, discarded: 0 },
      },
    ]);
    expect(store.listPoints(id)).toHaveLength(2);
  });

  it('passes its runtime to the batch: a run a dead runtime left recording is interrupted', () => {
    const store = startedStore();
    const outcomes: RecordingTaskOutcome[] = [];
    const handle = createRecordingTaskHandler({
      openStore: () => store,
      onOutcome: (outcome) => outcomes.push(outcome),
      runtime: createRuntimeOrigin(s(50)),
      isAppActive: () => true,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      now: () => s(52),
    });

    handle({ data: { locations: [location(51, 1)] }, error: null });

    expect(outcomes).toEqual([
      {
        kind: 'batch',
        clientId: id,
        result: { kind: 'interrupted', version: 1, stored: 0, discarded: 0 },
      },
    ]);
    expect(store.get(id)!.session.pauseReason).toBe('interrupted');
  });

  it('passes whether the app is on screen: away from it, a long gap cuts the segment', () => {
    const store = startedStore();
    const outcomes: RecordingTaskOutcome[] = [];
    const handle = createRecordingTaskHandler({
      openStore: () => store,
      onOutcome: (outcome) => outcomes.push(outcome),
      runtime: createRuntimeOrigin(s(50)),
      isAppActive: () => false,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      now: () => s(52),
    });

    handle({ data: { locations: [location(51, 1)] }, error: null });

    expect(outcomes).toEqual([
      {
        kind: 'batch',
        clientId: id,
        result: { kind: 'processed', version: 1, stored: 1, discarded: 0 },
      },
    ]);
    expect(store.get(id)!.session).toMatchObject({ state: 'recording', pauseReason: null });
    expect(store.get(id)!.session.gaps).toHaveLength(1);
  });

  it('passes whether the service survives a restart: without it, away from the screen interrupts', () => {
    const store = startedStore();
    const outcomes: RecordingTaskOutcome[] = [];
    const handle = createRecordingTaskHandler({
      openStore: () => store,
      onOutcome: (outcome) => outcomes.push(outcome),
      runtime: createRuntimeOrigin(s(50)),
      isAppActive: () => false,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: false,
      now: () => s(52),
    });

    handle({ data: { locations: [location(51, 1)] }, error: null });

    expect(outcomes).toEqual([
      {
        kind: 'batch',
        clientId: id,
        result: { kind: 'interrupted', version: 1, stored: 0, discarded: 0 },
      },
    ]);
  });

  it('opens the store once and keeps it for the next wake-ups', () => {
    const store = startedStore();
    const openStore = jest.fn(() => store);
    const handle = createRecordingTaskHandler({
      runtime: createRuntimeOrigin(s(0)),
      isAppActive: () => true,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      openStore,
      onOutcome: () => undefined,
    });

    handle({ data: { locations: [location(2, 1)] }, error: null });
    handle({ data: { locations: [location(4, 2)] }, error: null });

    expect(openStore).toHaveBeenCalledTimes(1);
    expect(store.listPoints(id)).toHaveLength(2);
  });

  it('reports a wake-up without an unfinished run, and an empty batch does nothing', () => {
    const outcomes: RecordingTaskOutcome[] = [];
    const openStore = jest.fn(createMemoryRecordingStore);
    const handle = createRecordingTaskHandler({
      runtime: createRuntimeOrigin(s(0)),
      isAppActive: () => true,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      openStore,
      onOutcome: (outcome) => outcomes.push(outcome),
    });

    handle({ data: { locations: [] }, error: null });
    expect(openStore).not.toHaveBeenCalled();

    handle({ data: { locations: [location(2, 1)] }, error: null });
    expect(outcomes).toEqual([{ kind: 'no_unfinished_run' }]);
  });

  it('reports the task error and a store that cannot be opened or read', () => {
    const outcomes: RecordingTaskOutcome[] = [];
    const damaged = new RecordingDatabaseError('newer app', 'newer_schema');
    const handle = createRecordingTaskHandler({
      runtime: createRuntimeOrigin(s(0)),
      isAppActive: () => true,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      openStore: () => {
        throw damaged;
      },
      onOutcome: (outcome) => outcomes.push(outcome),
    });

    handle({ data: null, error: { message: 'Location services are off' } });
    handle({ data: { locations: [location(2, 1)] }, error: null });

    expect(outcomes).toEqual([
      { kind: 'task_error', message: 'Location services are off' },
      { kind: 'store_unavailable', error: damaged },
    ]);
  });

  it('defines the task under its own name, apart from the GPS probe', async () => {
    const store = startedStore();
    registerRecordingTask({
      runtime: createRuntimeOrigin(s(0)),
      isAppActive: () => true,
      recoveryMaxGapS: 15,
      recoveryServiceSurvivesRestart: true,
      openStore: () => store,
      onOutcome: () => undefined,
    });

    expect(mockDefineTask).toHaveBeenCalledTimes(1);
    const [name, executor] = mockDefineTask.mock.calls[0] as [
      string,
      (body: { data: unknown; error: null }) => Promise<void>,
    ];
    expect(name).toBe(RECORDING_TASK);
    expect(name).not.toBe('terrun-gps-probe');

    await executor({ data: { locations: [location(2, 1)] }, error: null });
    expect(store.listPoints(id)).toHaveLength(1);
  });
});
