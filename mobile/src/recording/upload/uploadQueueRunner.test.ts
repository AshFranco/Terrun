import {
  ApiError,
  NetworkError,
  type ActivityUploadResponse,
  type CreateActivityRequest,
} from '@/api';

import { createActivityUploadQueue } from './uploadQueueRunner';
import { createMemoryUploadQueueStore } from './uploadQueueStore';
import type {
  UploadRecordedPoint,
  UploadRecordingSource,
  UploadStoredRecording,
} from './uploadTypes';

const USER_A = '01937c6a-1111-7000-8000-000000000001';
const USER_B = '01937c6a-2222-7000-8000-000000000002';
const RUN_1 = '01937c6a-3411-7000-8000-000000000001';
const RUN_2 = '01937c6a-3412-7000-8000-000000000002';
const SERVER_ACTIVITY_1 = '01937c6a-aaaa-7000-8000-000000000001';
const SERVER_ACTIVITY_2 = '01937c6a-aaaa-7000-8000-000000000002';

const T0 = Date.UTC(2026, 11, 26, 10, 0, 0);

function makeFinishedRecording(clientId: string, userId: string): UploadStoredRecording {
  return {
    clientId,
    userId,
    session: {
      state: 'finished',
      startedAt: T0,
      endedAt: T0 + 60_000,
      distanceM: 250,
    },
  };
}

function makeSamplePoints(): UploadRecordedPoint[] {
  return [
    {
      seq: 0,
      segment: 0,
      recordedAt: T0,
      lat: 18.47,
      lon: -69.94,
      altitudeM: 20,
      accuracyM: 6,
      speedMps: 3.0,
    },
    {
      seq: 1,
      segment: 0,
      recordedAt: T0 + 30_000,
      lat: 18.471,
      lon: -69.941,
      altitudeM: 21,
      accuracyM: 5,
      speedMps: 3.1,
    },
  ];
}

function createFakeRecordingSource() {
  const recordings = new Map<string, UploadStoredRecording>();
  const points = new Map<string, UploadRecordedPoint[]>();
  const removedIds: string[] = [];

  const source: UploadRecordingSource = {
    get: (clientId) => recordings.get(clientId) ?? null,
    listPoints: (clientId) => points.get(clientId) ?? [],
    remove: (clientId) => {
      removedIds.push(clientId);
      recordings.delete(clientId);
      points.delete(clientId);
    },
  };

  return {
    source,
    removedIds,
    seed(clientId: string, userId: string, pts: UploadRecordedPoint[] = makeSamplePoints()) {
      recordings.set(clientId, makeFinishedRecording(clientId, userId));
      points.set(clientId, pts);
    },
  };
}

describe('ActivityUploadQueue (CTZ-34 2/2, RF-16, D-34, D-86)', () => {
  it('queues offline runs with exponential backoff (5 s -> 30 s -> 2 min) and auto-uploads once online', async () => {
    let clock = 1_000_000;
    const uploadStore = createMemoryUploadQueueStore();
    const rec = createFakeRecordingSource();
    rec.seed(RUN_1, USER_A);

    const onUploaded = jest.fn();
    let online = false;
    const uploadFn = jest.fn(
      async (_payload: CreateActivityRequest): Promise<ActivityUploadResponse> => {
        if (!online) {
          throw new NetworkError();
        }
        return { id: SERVER_ACTIVITY_1, status: 'pending' };
      },
    );

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore: rec.source,
      uploadFn,
      now: () => clock,
      defaultDevice: () => 'android 35',
      defaultAppVersion: () => '0.1.0',
      onUploaded,
    });

    // Attempt 1 (Airplane Mode): stays queued, next retry at +5 s
    const first = await queue.enqueueFinishedRecording({
      clientId: RUN_1,
      userId: USER_A,
      activityType: 'run',
    });
    expect(first).toEqual({ outcome: 'queued', clientId: RUN_1, nextAttemptAt: 1_005_000 });
    expect(rec.removedIds).toEqual([]);

    // Too early (+4.9 s): flush does nothing
    clock = 1_004_900;
    expect(await queue.flushForUser(USER_A)).toEqual([]);
    expect(uploadFn).toHaveBeenCalledTimes(1);

    // Attempt 2 (+5 s, still offline): next retry at +30 s
    clock = 1_005_000;
    const second = await queue.flushForUser(USER_A);
    expect(second).toEqual([{ outcome: 'queued', clientId: RUN_1, nextAttemptAt: 1_035_000 }]);

    // Attempt 3 (+30 s, still offline): next retry at +2 min
    clock = 1_035_000;
    const third = await queue.flushForUser(USER_A);
    expect(third).toEqual([{ outcome: 'queued', clientId: RUN_1, nextAttemptAt: 1_155_000 }]);

    // Network returns -> uploads cleanly, deletes local run, notifies listener
    online = true;
    clock = 1_155_000;
    const fourth = await queue.flushForUser(USER_A);
    expect(fourth).toEqual([
      {
        outcome: 'uploaded',
        clientId: RUN_1,
        activityId: SERVER_ACTIVITY_1,
        activityStatus: 'pending',
      },
    ]);
    expect(rec.removedIds).toEqual([RUN_1]);
    expect(queue.listForUser(USER_A)).toEqual([]);
    expect(onUploaded).toHaveBeenCalledWith({
      clientId: RUN_1,
      activityId: SERVER_ACTIVITY_1,
      activityStatus: 'pending',
    });
  });

  it('recovers crashed in-flight uploads on restart and handles idempotent 200 OK retry (MT-09)', async () => {
    const clock = 5_000;
    const uploadStore = createMemoryUploadQueueStore();
    const rec = createFakeRecordingSource();
    rec.seed(RUN_1, USER_A);

    // Simulate previous app session killed while status was `uploading`
    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);
    uploadStore.markUploading(RUN_1, 1_500);

    const uploadFn = jest.fn(
      async (payload: CreateActivityRequest): Promise<ActivityUploadResponse> => {
        expect(payload.clientId).toBe(RUN_1);
        return { id: SERVER_ACTIVITY_1, status: 'processed' };
      },
    );

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore: rec.source,
      uploadFn,
      now: () => clock,
    });

    const outcomes = await queue.flushForUser(USER_A);
    expect(outcomes).toEqual([
      {
        outcome: 'uploaded',
        clientId: RUN_1,
        activityId: SERVER_ACTIVITY_1,
        activityStatus: 'processed',
      },
    ]);
    expect(rec.removedIds).toEqual([RUN_1]);
    expect(queue.listForUser(USER_A)).toEqual([]);
  });

  it('enforces multi-account isolation: User B never sees, uploads, or discards User A runs (D-86)', async () => {
    const uploadStore = createMemoryUploadQueueStore();
    const rec = createFakeRecordingSource();
    rec.seed(RUN_1, USER_A);

    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);

    const uploadFn = jest.fn(async (): Promise<ActivityUploadResponse> => ({
      id: SERVER_ACTIVITY_1,
      status: 'pending',
    }));

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore: rec.source,
      uploadFn,
      now: () => 2_000,
    });

    // User B signs in on the same phone -> zero visibility, zero API calls, discard blocked
    expect(queue.listForUser(USER_B)).toEqual([]);
    expect(await queue.flushForUser(USER_B)).toEqual([]);
    expect(await queue.retryNowForUser(USER_B)).toEqual([]);
    expect(queue.discardFailedForUser(RUN_1, USER_B)).toBe(false);
    expect(uploadFn).not.toHaveBeenCalled();

    // User A signs back in -> User A's run uploads cleanly
    const outcomes = await queue.flushForUser(USER_A);
    expect(outcomes[0]).toMatchObject({ outcome: 'uploaded', clientId: RUN_1 });
    expect(uploadFn).toHaveBeenCalledTimes(1);
  });

  it('preserves local recordings untouched on 401/403 auth errors without inflating retry attempts', async () => {
    const uploadStore = createMemoryUploadQueueStore();
    const rec = createFakeRecordingSource();
    rec.seed(RUN_1, USER_A);

    const uploadFn = jest
      .fn<Promise<ActivityUploadResponse>, [CreateActivityRequest]>()
      .mockRejectedValueOnce(new ApiError({ status: 401, code: 'INVALID_TOKEN' }))
      .mockResolvedValueOnce({ id: SERVER_ACTIVITY_1, status: 'pending' });

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore: rec.source,
      uploadFn,
      now: () => 10_000,
    });

    const paused = await queue.enqueueFinishedRecording({
      clientId: RUN_1,
      userId: USER_A,
      activityType: 'run',
    });

    expect(paused).toMatchObject({ outcome: 'queued', pausedForAuth: true });
    expect(uploadStore.get(RUN_1)?.attempts).toBe(0);
    expect(rec.removedIds).toEqual([]);

    // After re-auth, manual retry uploads it cleanly
    const retried = await queue.retryNowForUser(USER_A);
    expect(retried).toEqual([
      {
        outcome: 'uploaded',
        clientId: RUN_1,
        activityId: SERVER_ACTIVITY_1,
        activityStatus: 'pending',
      },
    ]);
  });

  it('never deletes or mutates a damaged recording when RecordingDatabaseError is thrown (D-86)', async () => {
    const uploadStore = createMemoryUploadQueueStore();
    const removeSpy = jest.fn();
    const recordingStore: UploadRecordingSource = {
      get: (clientId) => {
        if (clientId === RUN_1) {
          const err = new Error('inconsistent points') as Error & { code: string };
          err.name = 'RecordingDatabaseError';
          err.code = 'inconsistent_points';
          throw err;
        }
        return makeFinishedRecording(clientId, USER_A);
      },
      listPoints: () => makeSamplePoints(),
      remove: removeSpy,
    };

    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);
    uploadStore.enqueue({ clientId: RUN_2, userId: USER_A, activityType: 'run' }, 2_000);

    const uploadFn = jest.fn(async (): Promise<ActivityUploadResponse> => ({
      id: SERVER_ACTIVITY_2,
      status: 'pending',
    }));

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore,
      uploadFn,
      now: () => 3_000,
    });

    const outcomes = await queue.flushForUser(USER_A);

    // RUN_1 is left completely untouched on disk; RUN_2 behind it still uploads!
    expect(outcomes).toEqual([
      { outcome: 'unreadable', clientId: RUN_1 },
      {
        outcome: 'uploaded',
        clientId: RUN_2,
        activityId: SERVER_ACTIVITY_2,
        activityStatus: 'pending',
      },
    ]);
    expect(removeSpy).not.toHaveBeenCalledWith(RUN_1);
    expect(uploadStore.get(RUN_1)?.status).toBe('queued');
    expect(removeSpy).toHaveBeenCalledWith(RUN_2);
  });

  it('marks 409 ACTIVITY_OVERLAP as permanently failed and lets only the owner discard it', async () => {
    const uploadStore = createMemoryUploadQueueStore();
    const rec = createFakeRecordingSource();
    rec.seed(RUN_1, USER_A);

    const uploadFn = jest.fn(async () => {
      throw new ApiError({ status: 409, code: 'ACTIVITY_OVERLAP' });
    });

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore: rec.source,
      uploadFn,
      now: () => 10_000,
    });

    const outcome = await queue.enqueueFinishedRecording({
      clientId: RUN_1,
      userId: USER_A,
      activityType: 'run',
    });

    expect(outcome).toMatchObject({ outcome: 'failed', errorCode: 'ACTIVITY_OVERLAP' });
    // Subsequent flushes do not auto-retry permanently failed entries
    expect(await queue.flushForUser(USER_A)).toEqual([]);
    expect(uploadFn).toHaveBeenCalledTimes(1);

    expect(queue.discardFailedForUser(RUN_1, USER_B)).toBe(false);
    expect(queue.discardFailedForUser(RUN_1, USER_A)).toBe(true);
    expect(rec.removedIds).toEqual([RUN_1]);
    expect(queue.listForUser(USER_A)).toEqual([]);
  });

  it('serializes overlapping flushes so the same run is never POSTed concurrently (D-34)', async () => {
    const uploadStore = createMemoryUploadQueueStore();
    const rec = createFakeRecordingSource();
    rec.seed(RUN_1, USER_A);
    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);

    let resolveUpload!: (res: ActivityUploadResponse) => void;
    const uploadFn = jest.fn(
      () =>
        new Promise<ActivityUploadResponse>((resolve) => {
          resolveUpload = resolve;
        }),
    );

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore: rec.source,
      uploadFn,
      now: () => 2_000,
    });

    const p1 = queue.flushForUser(USER_A);
    const p2 = queue.flushForUser(USER_A);

    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(uploadFn).toHaveBeenCalledTimes(1);

    resolveUpload({ id: SERVER_ACTIVITY_1, status: 'pending' });
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(uploadFn).toHaveBeenCalledTimes(1);
    expect(r1).toHaveLength(1);
    expect(r2).toEqual([]);
  });
});
