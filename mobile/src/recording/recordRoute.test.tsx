import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { useMeQuery } from '@/api';
import { t } from '@/i18n';
import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';
import { getRecordingStore } from '@/storage/recordingStoreInstance';

import RecordRoute from '../../app/(tabs)/record';
import { recordingLocationService } from './recordingLocation';
import { runnerId, type FakeLocationService } from './testing/recordingFixtures';
import {
  getActivityUploadQueue,
  type ActivityUploadQueue,
  type UploadAttemptOutcome,
} from './upload';

const clientId = 'c4d2e3f4-7a8b-4c9d-8e0f-1a2b3c4d5e6f';

const mockPush = jest.fn();
const mockIsFocused = jest.fn(() => true);
const mockNavigation = { setOptions: jest.fn(), isFocused: () => mockIsFocused() };
const mockRouter = { push: mockPush };

jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  useRouter: () => mockRouter,
}));

jest.mock('./upload/uploadQueueInstance', () => ({ getActivityUploadQueue: jest.fn(() => null) }));

jest.mock('@/api', () => ({
  ...jest.requireActual('@/api'),
  useMeQuery: jest.fn(),
  // No server thresholds: P-08 uses the fallback, which is enough to read `isEnabled`.
  usePublicSettingsQuery: () => ({ data: undefined }),
}));

jest.mock('@/state', () => ({
  ...jest.requireActual('@/state'),
  useSessionStore: (select: (state: { user: { id: string } }) => unknown) =>
    select({ user: { id: 'a7c0e5b2-0000-4000-8000-0000000000a1' } }),
}));

jest.mock('@/storage/recordingStoreInstance', () => ({ getRecordingStore: jest.fn() }));

jest.mock('./recordingLocation', () => {
  const fixtures = jest.requireActual('./testing/recordingFixtures');
  return { recordingLocationService: fixtures.createFakeLocationService() };
});

jest.mock('@/onboarding/locationPermissions', () => {
  const fixtures = jest.requireActual('./testing/recordingFixtures');
  return {
    ...jest.requireActual('@/onboarding/locationPermissions'),
    readLocationPermissionsSnapshot: async () => fixtures.permission('granted'),
  };
});

jest.mock('@/utils/clientId', () => ({
  ...jest.requireActual('@/utils/clientId'),
  newClientId: () => 'c4d2e3f4-7a8b-4c9d-8e0f-1a2b3c4d5e6f',
}));

type MeQueryResult = ReturnType<typeof useMeQuery>;

function meReturns(data: unknown): void {
  jest.mocked(useMeQuery).mockReturnValue({ data } as MeQueryResult);
}

async function startRunAndReadAutoPause(store: RecordingStore): Promise<boolean | undefined> {
  render(<RecordRoute />);
  const start = await screen.findByRole('button', { name: t('run.start') });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.press(start);
  await waitFor(() => expect(store.get(clientId)).not.toBeNull());
  return store.get(clientId)?.autoPause.isEnabled;
}

describe('P-08 route: auto-pause default (CTZ-33, LLD §5.1)', () => {
  let store: RecordingStore;

  // Same cold first render as in RecordScreen.test.tsx: pay it once, outside the tests.
  beforeAll(async () => {
    meReturns(undefined);
    jest.mocked(getRecordingStore).mockReturnValue(createMemoryRecordingStore());
    render(<RecordRoute />);
    expect(await screen.findByText(t('run.ready'))).toBeTruthy();
    cleanup();
  });

  beforeEach(() => {
    store = createMemoryRecordingStore();
    jest.mocked(getRecordingStore).mockReturnValue(store);
    (recordingLocationService as FakeLocationService).running = false;
  });

  it('treats auto-pause as on while /me has not loaded the runner preference', async () => {
    meReturns(undefined);

    expect(await startRunAndReadAutoPause(store)).toBe(true);
    expect(store.get(clientId)?.userId).toBe(runnerId);
  });

  it('treats auto-pause as on when the preferences carry no isAutoPauseEnabled', async () => {
    meReturns({ preferences: {} });

    expect(await startRunAndReadAutoPause(store)).toBe(true);
  });

  it('keeps auto-pause off when the runner turned it off', async () => {
    meReturns({ preferences: { isAutoPauseEnabled: false } });

    expect(await startRunAndReadAutoPause(store)).toBe(false);
  });
});

describe('P-08 route: upload of the finished run (CTZ-34)', () => {
  let store: RecordingStore;
  let enqueue: jest.Mock;

  async function finishARun(outcome: UploadAttemptOutcome): Promise<void> {
    enqueue = jest.fn(async () => outcome);
    jest.mocked(getActivityUploadQueue).mockReturnValue({
      enqueueFinishedRecording: enqueue,
      listForUser: () => [],
      subscribe: () => () => undefined,
    } as unknown as ActivityUploadQueue);
    await startRunAndReadAutoPause(store);
    fireEvent.press(await screen.findByRole('button', { name: t('run.finish.action') }));
    fireEvent.press(await screen.findByRole('button', { name: t('run.finish.confirm.ok') }));
    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(t('run.ready'))).toBeTruthy();
  }

  const uploaded = {
    outcome: 'uploaded',
    clientId,
    activityId: '01937c6a-aaaa-7000-8000-000000000001',
    activityStatus: 'pending',
  } as const;

  beforeEach(() => {
    meReturns(undefined);
    store = createMemoryRecordingStore();
    jest.mocked(getRecordingStore).mockReturnValue(store);
    (recordingLocationService as FakeLocationService).running = false;
    mockPush.mockClear();
    mockIsFocused.mockReturnValue(true);
  });

  afterEach(() => {
    jest.mocked(getActivityUploadQueue).mockReturnValue(null);
  });

  it('queues the run as its owner and opens P-09 once it is uploaded', async () => {
    await finishARun(uploaded);

    expect(enqueue).toHaveBeenCalledWith({ clientId, userId: runnerId, activityType: 'run' });
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/activity/[id]/summary',
        params: { id: uploaded.activityId },
      }),
    );
  });

  it('stays on P-08 when the run waits for a connection', async () => {
    await finishARun({ outcome: 'queued', clientId, nextAttemptAt: 5_000 });

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does not pull the runner back if P-08 is no longer on screen', async () => {
    mockIsFocused.mockReturnValue(false);
    await finishARun(uploaded);

    expect(mockPush).not.toHaveBeenCalled();
  });
});
