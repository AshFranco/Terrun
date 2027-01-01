import { NetworkError, type ActivityUploadResponse, type CreateActivityRequest } from '@/api';
import { processLocationBatch } from '@/recording/locationBatch';
import {
  createRecordingSession,
  finishRecording,
  startRecording,
} from '@/recording/recordingSession';
import { at, autoPause, fixAt, runnerId } from '@/recording/testing/recordingFixtures';
import type { RecordingStore } from '@/storage/recordingStore';
import type { SqlDriver } from '@/storage/sqlDriver';
import { createSqliteRecordingStore } from '@/storage/sqliteRecordingStore';
import { openNodeSqliteDriver } from '@/storage/testing/nodeSqliteDriver';

import { createActivityUploadQueue, type ActivityUploadQueue } from './uploadQueueRunner';
import { createSqliteUploadQueueStore } from './uploadQueueStore';

const runId = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';
const otherRunnerId = '01937c6a-2222-7000-8000-000000000002';
const activityId = '01937c6a-aaaa-7000-8000-000000000001';

/** P-08's real store and the queue on one SQLite connection, as in the app (CTZ-34, D-68). */
describe('recording store and upload queue on the same database (CTZ-34)', () => {
  let driver: SqlDriver;
  let store: RecordingStore;
  let clock: number;
  let isOnline: boolean;
  let sent: CreateActivityRequest[];

  /** A new queue on the same database: what a new JS runtime builds after the app dies. */
  function openQueue(activeUserId: string = runnerId): ActivityUploadQueue {
    return createActivityUploadQueue({
      uploadStore: createSqliteUploadQueueStore(driver),
      recordingStore: store,
      uploadFn: async (payload): Promise<ActivityUploadResponse> => {
        sent.push(payload);
        if (!isOnline) {
          throw new NetworkError();
        }
        return { id: activityId, status: 'pending' };
      },
      getActiveUserId: () => activeUserId,
      now: () => clock,
      defaultDevice: () => 'android 35',
      defaultAppVersion: () => '0.1.0',
    });
  }

  function recordRun(): void {
    store.create(
      runId,
      runnerId,
      startRecording(createRecordingSession(), at(0)),
      autoPause,
      at(0),
    );
    processLocationBatch(store, runId, [fixAt(2, 0), fixAt(6, 1), fixAt(10, 2)], () => at(10));
  }

  function finishRun(): void {
    const run = store.get(runId)!;
    store.saveSession(runId, finishRecording(run.session, at(12)), run.version, at(12));
  }

  beforeEach(() => {
    driver = openNodeSqliteDriver(':memory:');
    store = createSqliteRecordingStore(driver);
    clock = at(12);
    isOnline = true;
    sent = [];
  });

  afterEach(() => {
    driver.close();
  });

  it('uploads a finished run the app never queued because it died first', async () => {
    recordRun();
    finishRun();

    await openQueue().flushForUser(runnerId);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ clientId: runId, type: 'run' });
    expect(sent[0]!.points).toHaveLength(3);
    expect(store.get(runId)).toBeNull();
    expect(store.listPoints(runId)).toEqual([]);
  });

  it('keeps a run finished in airplane mode and uploads it with the same clientId later', async () => {
    isOnline = false;
    recordRun();
    finishRun();
    const result = await openQueue().enqueueFinishedRecording({
      clientId: runId,
      userId: runnerId,
      activityType: 'run',
    });
    expect(result).toMatchObject({ outcome: 'queued' });
    expect(store.listPoints(runId)).toHaveLength(3);

    isOnline = true;
    clock = at(12) + 5_000;
    const reopened = openQueue();
    await reopened.flushForUser(runnerId);

    expect(sent.map((payload) => payload.clientId)).toEqual([runId, runId]);
    expect(store.get(runId)).toBeNull();
    expect(reopened.listForUser(runnerId)).toEqual([]);
  });

  it('never queues a run still in progress', async () => {
    recordRun();

    await openQueue().flushForUser(runnerId);

    expect(sent).toEqual([]);
    expect(store.findUnfinished(runnerId)?.clientId).toBe(runId);
  });

  it("leaves another runner's finished run on the phone (D-86)", async () => {
    recordRun();
    finishRun();

    const queue = openQueue(otherRunnerId);
    await queue.flushForUser(otherRunnerId);

    expect(sent).toEqual([]);
    expect(queue.listForUser(otherRunnerId)).toEqual([]);
    expect(store.get(runId)?.userId).toBe(runnerId);
  });
});
