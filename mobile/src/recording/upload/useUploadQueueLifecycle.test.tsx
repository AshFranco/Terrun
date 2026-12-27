import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';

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

function makeRecordingSource(clientId: string, userId: string): UploadRecordingSource {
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
  const points = new Map<string, UploadRecordedPoint[]>([
    [
      clientId,
      [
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
      ],
    ],
  ]);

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
    // Backoff has not elapsed yet at clock=2000; tapping Reintentar ahora forces immediate upload
    await act(async () => {
      fireEvent.press(screen.getByTestId('pending-uploads-retry-button'));
    });

    await waitFor(() => expect(uploadFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId('pending-uploads-card')).toBeNull());
  });

  it('shows permanent failure reason and allows discarding via PendingUploadsCard', async () => {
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

    expect(screen.getByTestId(`pending-upload-failed-${RUN_1}`)).toBeTruthy();
    expect(
      screen.getByText('Esta actividad se superpone en horario con otra carrera tuya.'),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId(`pending-upload-discard-${RUN_1}`));

    await waitFor(() => expect(screen.queryByTestId('pending-uploads-card')).toBeNull());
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
