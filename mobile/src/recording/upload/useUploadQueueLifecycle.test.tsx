import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert, AppState, type AlertButton, type AppStateStatus } from 'react-native';

import { ApiError, NetworkError, type ActivityUploadResponse } from '@/api';
import { sessionStore, type AuthResponse } from '@/state';

import { PendingUploadsCard } from './PendingUploadsCard';
import { createActivityUploadQueue } from './uploadQueueRunner';
import { createMemoryUploadQueueStore } from './uploadQueueStore';
import type {
  UploadRecordedPoint,
  UploadRecordingSource,
  UploadStoredRecording,
} from './uploadTypes';
import {
  invalidateCachesAfterActivityUpload,
  usePendingUploads,
  useUploadQueueLifecycle,
} from './useUploadQueueLifecycle';

const mockSecureStoreMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
}));

const USER_A = '01937c6a-1111-7000-8000-000000000001';
const RUN_1 = '01937c6a-3421-7000-8000-000000000001';
const RUN_2 = '01937c6a-3422-7000-8000-000000000002';
const SERVER_ID = '01937c6a-bbbb-7000-8000-000000000001';
const T0 = Date.UTC(2026, 11, 26, 10, 0, 0);

function makeSession(userId: string): AuthResponse {
  return {
    accessToken: 'jwt-upload',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'refresh-upload',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: userId,
      email: 'corredor@terrun.test',
      displayName: 'Corredor',
      handle: 'corredor',
      isEmailVerified: true,
      role: 'runner',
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
      accuracyM: 5,
      speedMps: 3,
    },
    {
      seq: 1,
      segment: 0,
      recordedAt: T0 + 20_000,
      lat: 18.471,
      lon: -69.941,
      altitudeM: 20,
      accuracyM: 5,
      speedMps: 3,
    },
  ];
}

function makeRecordingSource(
  clientId: string,
  userId: string,
  customPoints: UploadRecordedPoint[] = makeSamplePoints(),
): UploadRecordingSource {
  const recordings = new Map<string, UploadStoredRecording>([
    [
      clientId,
      {
        clientId,
        userId,
        session: { state: 'finished', startedAt: T0, endedAt: T0 + 45_000, distanceM: 200 },
      },
    ],
  ]);
  const points = new Map<string, UploadRecordedPoint[]>([[clientId, customPoints]]);

  return {
    get: (id) => recordings.get(id) ?? null,
    listPoints: (id) => points.get(id) ?? [],
    remove: (id) => {
      recordings.delete(id);
      points.delete(id);
    },
  };
}

describe('useUploadQueueLifecycle & PendingUploadsCard (CTZ-34 2/2)', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not flush while unauthenticated, flushes on login and AppState foreground, and renders PendingUploadsCard', async () => {
    let appStateHandler: ((state: AppStateStatus) => void) | null = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateHandler = handler;
      return { remove: jest.fn() };
    });

    const uploadStore = createMemoryUploadQueueStore();
    const recordingStore = makeRecordingSource(RUN_1, USER_A);
    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, 1_000);

    let online = false;
    const uploadFn = jest.fn(async (): Promise<ActivityUploadResponse> => {
      if (!online) {
        throw new NetworkError();
      }
      return { id: SERVER_ID, status: 'pending' };
    });

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore,
      uploadFn,
      now: () => 2_000,
    });

    function Harness(): React.JSX.Element {
      useUploadQueueLifecycle(queue, { now: () => 2_000 });
      const { entries, retryNow, discardFailed } = usePendingUploads(queue);
      return (
        <PendingUploadsCard
          entries={entries}
          onRetryNow={retryNow}
          onDiscardFailed={discardFailed}
        />
      );
    }

    render(<Harness />);

    // Unauthenticated: card hidden and zero uploads attempted
    expect(screen.queryByTestId('pending-uploads-card')).toBeNull();
    expect(uploadFn).not.toHaveBeenCalled();

    // Sign in while offline: first flush fails with NetworkError and shows the pending card
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(USER_A));
    });

    await waitFor(() => expect(uploadFn).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('pending-uploads-card')).toBeTruthy();
    expect(screen.getByText('1 actividad pendiente de subida')).toBeTruthy();

    // Return to foreground once online + tap retryNow: uploads cleanly and hides card
    online = true;
    await act(async () => {
      appStateHandler?.('active');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('pending-uploads-retry-button'));
    });

    await waitFor(() => expect(uploadFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId('pending-uploads-card')).toBeNull());
  });

  it('keeps retrying a healthy offline run on all 4 backoff steps even when a damaged run is queued ahead of it', async () => {
    jest.useFakeTimers();
    const baseTime = 1_000_000;
    jest.setSystemTime(baseTime);

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(USER_A));
    });

    const uploadStore = createMemoryUploadQueueStore();
    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, baseTime - 5_000);
    uploadStore.enqueue({ clientId: RUN_2, userId: USER_A, activityType: 'run' }, baseTime - 1_000);

    const recordingStore: UploadRecordingSource = {
      get: (clientId) => {
        if (clientId === RUN_1) {
          const err = new Error('unreadable') as Error & { code: string };
          err.name = 'RecordingDatabaseError';
          err.code = 'unreadable_session';
          throw err;
        }
        return {
          clientId,
          userId: USER_A,
          session: { state: 'finished', startedAt: T0, endedAt: T0 + 45_000, distanceM: 200 },
        };
      },
      listPoints: () => makeSamplePoints(),
      remove: jest.fn(),
    };

    const uploadFn = jest.fn(async () => {
      throw new NetworkError();
    });

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore,
      uploadFn,
      now: () => Date.now(),
    });

    function Harness(): React.JSX.Element {
      useUploadQueueLifecycle(queue, { now: () => Date.now() });
      return <></>;
    }

    const view = render(<Harness />);

    // Attempt 1 (t = 0)
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(uploadFn).toHaveBeenCalledTimes(1);

    // Attempt 2 (t = +5 s)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5_000);
    });
    expect(uploadFn).toHaveBeenCalledTimes(2);

    // Attempt 3 (t = +30 s)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(uploadFn).toHaveBeenCalledTimes(3);

    // Attempt 4 (t = +2 min) -> 4 total attempts within 10 minutes despite damaged RUN_1
    await act(async () => {
      await jest.advanceTimersByTimeAsync(120_000);
    });
    expect(uploadFn).toHaveBeenCalledTimes(4);

    // Damaged RUN_1 was never deleted
    expect(recordingStore.remove).not.toHaveBeenCalled();
    view.unmount();
  });

  it('backs off cleanly instead of spinning when recordingStore throws a general SQLite error', async () => {
    jest.useFakeTimers();
    const baseTime = 2_000_000;
    jest.setSystemTime(baseTime);

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(USER_A));
    });

    const uploadStore = createMemoryUploadQueueStore();
    uploadStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, baseTime - 1_000);

    let sqliteBusy = true;
    const getSpy = jest.fn((clientId: string) => {
      if (sqliteBusy) {
        throw new Error('SQLITE_BUSY: database is locked');
      }
      return {
        clientId,
        userId: USER_A,
        session: {
          state: 'finished' as const,
          startedAt: T0,
          endedAt: T0 + 45_000,
          distanceM: 200,
        },
      };
    });

    const recordingStore: UploadRecordingSource = {
      get: getSpy,
      listPoints: () => makeSamplePoints(),
      remove: jest.fn(),
    };

    const uploadFn = jest.fn(async (): Promise<ActivityUploadResponse> => ({
      id: SERVER_ID,
      status: 'pending',
    }));

    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore,
      uploadFn,
      now: () => Date.now(),
    });

    function Harness(): React.JSX.Element {
      useUploadQueueLifecycle(queue, { now: () => Date.now() });
      return <></>;
    }

    const view = render(<Harness />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getSpy).toHaveBeenCalledTimes(1);

    // Advance 4 seconds: must NOT spin (still 1 read, waiting for 5 s backoff!)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(4_000);
    });
    expect(getSpy).toHaveBeenCalledTimes(1);

    // At +5 s SQLite recovers -> 2nd read succeeds and uploads cleanly
    sqliteBusy = false;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_000);
    });
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(uploadFn).toHaveBeenCalledTimes(1);
    expect(recordingStore.remove).toHaveBeenCalledWith(RUN_1);
    view.unmount();
  });

  it('catches unexpected uploadStore SQLite rejections and backs off instead of spinning at 0 ms', async () => {
    jest.useFakeTimers();
    const baseTime = 3_000_000;
    jest.setSystemTime(baseTime);

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(USER_A));
    });

    const baseStore = createMemoryUploadQueueStore();
    baseStore.enqueue({ clientId: RUN_1, userId: USER_A, activityType: 'run' }, baseTime - 1_000);

    let failList = true;
    const listSpy = jest.fn((userId: string) => {
      if (failList) {
        throw new Error('SQLITE_IOERR: disk I/O error');
      }
      return baseStore.listForUser(userId);
    });
    const flakyUploadStore = {
      ...baseStore,
      listForUser: listSpy,
    };

    const recordingStore = makeRecordingSource(RUN_1, USER_A);
    const uploadFn = jest.fn(async (): Promise<ActivityUploadResponse> => ({
      id: SERVER_ID,
      status: 'pending',
    }));

    const queue = createActivityUploadQueue({
      uploadStore: flakyUploadStore,
      recordingStore,
      uploadFn,
      now: () => Date.now(),
    });

    function Harness(): React.JSX.Element {
      useUploadQueueLifecycle(queue, { now: () => Date.now() });
      return <></>;
    }

    const view = render(<Harness />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    // Called once in flushForUser + once in scheduleNextRetry (both caught cleanly, no unhandled rejection)
    const callsAfterFirst = listSpy.mock.calls.length;
    expect(callsAfterFirst).toBeLessThanOrEqual(2);

    // Advance 4 seconds: zero extra reads (backed off to 5 s, NOT 1,000 reads/s)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(4_000);
    });
    expect(listSpy).toHaveBeenCalledTimes(callsAfterFirst);

    // At +5 s SQLite recovers -> uploads cleanly
    failList = false;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_000);
    });
    expect(uploadFn).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('always displays localized Spanish copy from es.json (never English local validation messages) and confirms before discarding', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(USER_A));
    });

    let capturedButtons: AlertButton[] | undefined;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      capturedButtons = buttons;
    });

    const uploadStore = createMemoryUploadQueueStore();
    // Only 1 GPS point -> triggers LocalPayloadValidationError('An activity needs at least 2 GPS points.', 'LOCAL_TOO_FEW_POINTS')
    const recordingStore = makeRecordingSource(RUN_1, USER_A, [makeSamplePoints()[0]!]);
    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore,
      uploadFn: async () => ({ id: SERVER_ID, status: 'pending' }),
      now: () => 5_000,
    });

    await queue.enqueueFinishedRecording({ clientId: RUN_1, userId: USER_A, activityType: 'run' });

    function Harness(): React.JSX.Element {
      const { entries, retryNow, discardFailed } = usePendingUploads(queue);
      return (
        <PendingUploadsCard
          entries={entries}
          onRetryNow={retryNow}
          onDiscardFailed={discardFailed}
        />
      );
    }

    render(<Harness />);

    expect(screen.getByTestId(`pending-upload-failed-${RUN_1}`)).toBeTruthy();
    expect(
      screen.getByText('No se grabó ningún recorrido. Puede que no hubiera señal GPS.'),
    ).toBeTruthy();
    expect(screen.queryByText(/GPS points/i)).toBeNull();

    // Tapping Descartar asks for confirmation first (does NOT delete on a single tap)
    fireEvent.press(screen.getByTestId(`pending-upload-discard-${RUN_1}`));
    expect(alertSpy).toHaveBeenCalledWith(
      '¿Descartar esta actividad?',
      'Se eliminará de este teléfono de forma permanente y no se subirá a tu perfil.',
      expect.any(Array),
      { cancelable: true },
    );
    expect(screen.getByTestId(`pending-upload-failed-${RUN_1}`)).toBeTruthy();

    // Pressing Cancel keeps the failed run untouched
    const cancelBtn = capturedButtons?.find((b) => b.style === 'cancel');
    await act(async () => {
      cancelBtn?.onPress?.();
    });
    expect(screen.getByTestId(`pending-upload-failed-${RUN_1}`)).toBeTruthy();

    // Confirming destructive Discard deletes the failed run and hides the card
    const confirmBtn = capturedButtons?.find((b) => b.style === 'destructive');
    await act(async () => {
      confirmBtn?.onPress?.();
    });
    await waitFor(() => expect(screen.queryByTestId('pending-uploads-card')).toBeNull());
  });

  it('shows Spanish server error message for 409 ACTIVITY_OVERLAP', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(USER_A));
    });

    const uploadStore = createMemoryUploadQueueStore();
    const recordingStore = makeRecordingSource(RUN_1, USER_A);
    const queue = createActivityUploadQueue({
      uploadStore,
      recordingStore,
      uploadFn: async () => {
        throw new ApiError({ status: 409, code: 'ACTIVITY_OVERLAP' });
      },
      now: () => 5_000,
    });

    await queue.enqueueFinishedRecording({ clientId: RUN_1, userId: USER_A, activityType: 'run' });

    function Harness(): React.JSX.Element {
      const { entries, retryNow, discardFailed } = usePendingUploads(queue);
      return (
        <PendingUploadsCard
          entries={entries}
          onRetryNow={retryNow}
          onDiscardFailed={discardFailed}
        />
      );
    }

    render(<Harness />);

    expect(
      screen.getByText('Esta actividad se superpone en horario con otra carrera tuya.'),
    ).toBeTruthy();
  });

  it('invalidates activities, profile, zones, and feed caches after an upload succeeds', async () => {
    const invalidateQueries = jest.fn(async () => undefined);
    await invalidateCachesAfterActivityUpload({ invalidateQueries });

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['me', 'activities'] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['me'] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['zones'] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['feed'] });
  });
});
