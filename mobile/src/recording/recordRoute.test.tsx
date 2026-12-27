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

const clientId = 'c4d2e3f4-7a8b-4c9d-8e0f-1a2b3c4d5e6f';

jest.mock('expo-router', () => ({
  useNavigation: () => ({ setOptions: jest.fn() }),
  useRouter: () => ({ push: jest.fn() }),
}));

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
