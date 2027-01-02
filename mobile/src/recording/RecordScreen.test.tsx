import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AppState, StyleSheet, Text, type AppStateStatus } from 'react-native';

import { t, type TranslationKey } from '@/i18n';
import type { LocationPermissionSnapshot } from '@/onboarding/locationPermissions';
import type { NotificationPermissionLevel } from '@/onboarding/notificationPermission';
import { createMemoryRecordingStore } from '@/storage/memoryRecordingStore';
import type { RecordingStore } from '@/storage/recordingStore';
import { colors, layout } from '@/theme';

import { processLocationBatch } from './locationBatch';
import { RecordScreen } from './RecordScreen';
import { createRecordingSession, startRecording } from './recordingSession';
import { RECOVERY_MAX_GAP_S } from './recoveryFallback';
import { createRuntimeOrigin, type RuntimeOrigin } from './runtimeOrigin';
import {
  at,
  autoPause,
  createFakeLocationService,
  fixAt,
  permission,
  runnerId,
  type FakeLocationService,
} from './testing/recordingFixtures';
import type { RecordScreenDependencies } from './useRecordingScreen';

const id = 'b3a1c1de-6f1e-4c55-9d1c-2a9b7f0e4a11';

type Setup = {
  store: RecordingStore;
  location: FakeLocationService;
  clock: { now: number };
  onOpenPermissions: jest.Mock;
  unmount: () => void;
};

function renderScreen(
  options: {
    permission?: LocationPermissionSnapshot;
    notifications?: NotificationPermissionLevel;
    userId?: string | null;
    prepare?: (setup: Setup) => void;
    /** The JS runtime P-08 opens in; by default it started with the run, at `at(0)`. */
    runtime?: RuntimeOrigin;
    /** Whether the app is in the foreground; by default it is. */
    isAppActive?: () => boolean;
    onFinished?: (clientId: string) => void;
    idleNotice?: React.ReactNode;
  } = {},
): Setup {
  const setup: Setup = {
    store: createMemoryRecordingStore(),
    location: createFakeLocationService(),
    clock: { now: at(0) },
    onOpenPermissions: jest.fn(),
    unmount: () => undefined,
  };
  options.prepare?.(setup);
  const dependencies: RecordScreenDependencies = {
    store: setup.store,
    location: setup.location,
    newClientId: () => id,
    now: () => setup.clock.now,
    isAppActive: options.isAppActive ?? (() => true),
    runtime: options.runtime ?? createRuntimeOrigin(at(0)),
    recoveryMaxGapS: RECOVERY_MAX_GAP_S,
    readPermission: async () => options.permission ?? permission('granted'),
    readNotificationPermission: async () => options.notifications ?? 'granted',
  };
  setup.unmount = render(
    <RecordScreen
      userId={options.userId === undefined ? runnerId : options.userId}
      autoPause={autoPause}
      dependencies={dependencies}
      onOpenPermissions={setup.onOpenPermissions}
      onFinished={options.onFinished}
      idleNotice={options.idleNotice}
    />,
  ).unmount;
  return setup;
}

/** Replaces AppState's listeners; `change` sends a state to the ones still subscribed. */
function fakeAppState(): { change: (state: AppStateStatus) => void; listeners: () => number } {
  const handlers = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    handlers.add(handler);
    return { remove: () => handlers.delete(handler) } as ReturnType<
      typeof AppState.addEventListener
    >;
  });
  return {
    change: (state) => [...handlers].forEach((handler) => handler(state)),
    listeners: () => handlers.size,
  };
}

/** A run already recording with two points, the location task still running. */
function withRecordingRun(setup: Setup): void {
  setup.store.create(
    id,
    runnerId,
    startRecording(createRecordingSession(), at(0)),
    autoPause,
    at(0),
  );
  processLocationBatch(setup.store, id, [fixAt(2, 0), fixAt(6, 1)], () => at(6));
  setup.location.running = true;
  setup.clock.now = at(7);
}

async function expectStatus(text: string): Promise<void> {
  expect(await screen.findByText(text)).toBeTruthy();
}

function backgroundOf(testID: string): unknown {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;
}

describe('P-08 Grabar (CTZ-33)', () => {
  // The first render loads the screen's icons, SVG and styles cold. Doing it once here keeps that
  // cost out of the first state test, which otherwise can pass 5 s on a loaded machine.
  beforeAll(async () => {
    renderScreen();
    await expectStatus(t('run.ready'));
    cleanup();
  });

  it('1 · ready: empty figures and Start, the only accent', async () => {
    renderScreen();

    await expectStatus(t('run.ready'));
    expect(screen.getByTestId('record-distance')).toHaveTextContent('0.0');
    expect(screen.getByTestId('record-time')).toHaveTextContent('00:00');
    expect(screen.getByTestId('record-pace')).toHaveTextContent('--:--');
    await waitFor(() => expect(screen.getByRole('button', { name: t('run.start') })).toBeEnabled());
    expect(backgroundOf('record-start')).toBe(colors.brand.primary);
    expect(
      screen.getByTestId('record-map-slot', { includeHiddenElements: true }).props
        .importantForAccessibility,
    ).toBe('no-hide-descendants');
  });

  it('5 · Start creates the run and searches for signal until the first point', async () => {
    const { store, location } = renderScreen();
    await waitFor(() => expect(screen.getByRole('button', { name: t('run.start') })).toBeEnabled());

    fireEvent.press(screen.getByRole('button', { name: t('run.start') }));

    await expectStatus(t('run.searching'));
    expect(store.findUnfinished(runnerId)).toMatchObject({ clientId: id, userId: runnerId });
    expect(location.starts).toBe(1);
    expect(screen.getByRole('button', { name: t('run.pause') })).toBeTruthy();
    expect(screen.getByRole('button', { name: t('run.finish.action') })).toBeTruthy();
  });

  it('does not start without a signed-in runner', async () => {
    const { store, location } = renderScreen({ userId: null });
    await waitFor(() => expect(screen.getByRole('button', { name: t('run.start') })).toBeEnabled());

    fireEvent.press(screen.getByRole('button', { name: t('run.start') }));

    await waitFor(() => expect(screen.getByTestId('record-start')).toBeEnabled());
    expect(store.findUnfinished(null)).toBeNull();
    expect(location.starts).toBe(0);
  });

  it('6 · no permission: explains it and opens P-06', async () => {
    const { onOpenPermissions } = renderScreen({ permission: permission('denied') });

    await expectStatus(t('run.noPermission.title'));
    expect(screen.getByText(t('run.noPermission.help'))).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: t('run.noPermission.action') }));
    expect(onOpenPermissions).toHaveBeenCalledTimes(1);
  });

  it('phone GPS off: its own texts, and the button opens P-06', async () => {
    const { onOpenPermissions } = renderScreen({ permission: permission('services_disabled') });

    await expectStatus(t('run.servicesDisabled.title'));
    expect(screen.getByText(t('run.servicesDisabled.help'))).toBeTruthy();
    // The approved copy (Diana, 30/12), so a change in es.json does not slip through.
    expect(t('run.servicesDisabled.title')).toBe('GPS del teléfono apagado');
    expect(t('run.servicesDisabled.help')).toBe('Enciéndelo para grabar tu carrera.');
    fireEvent.press(screen.getByRole('button', { name: t('map.locationBanner.action') }));
    expect(onOpenPermissions).toHaveBeenCalledTimes(1);
  });

  it('2 · recording: live figures, neutral buttons; Pause goes to state 3', async () => {
    const { store } = renderScreen({ prepare: withRecordingRun });

    await expectStatus(t('run.recording'));
    expect(screen.getByTestId('record-time')).toHaveTextContent('00:07');
    expect(screen.getByTestId('record-pace')).not.toHaveTextContent('--:--');
    expect(backgroundOf('record-pause')).not.toBe(colors.brand.primary);
    expect(backgroundOf('record-finish')).not.toBe(colors.brand.primary);

    fireEvent.press(screen.getByRole('button', { name: t('run.pause') }));

    await expectStatus(t('run.paused'));
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'manual' });
    expect(screen.getByRole('button', { name: t('run.resume') })).toBeTruthy();
    expect(screen.getByTestId('record-pace')).not.toHaveTextContent('--:--');
  });

  it('the action buttons are new ones after Pause, not the recording ones reused', async () => {
    renderScreen({ prepare: withRecordingRun });
    await expectStatus(t('run.recording'));
    const pauseButton = screen.getByTestId('record-pause');
    const finishWhileRecording = screen.getByTestId('record-finish');

    fireEvent.press(screen.getByRole('button', { name: t('run.pause') }));

    await expectStatus(t('run.paused'));
    // Distinct keys per button and state (Ashley, #247): React mounts them again.
    expect(screen.getByTestId('record-resume')).not.toBe(pauseButton);
    expect(screen.getByTestId('record-finish')).not.toBe(finishWhileRecording);
    expect(screen.getByRole('button', { name: t('run.finish.action') })).toBeTruthy();
  });

  it('4 · automatic pause with its help; Resume opens a new segment', async () => {
    const { store } = renderScreen({
      prepare: (setup) => {
        withRecordingRun(setup);
        setup.clock.now = at(60);
      },
    });

    await expectStatus(t('run.autoPaused.title'));
    expect(screen.getByText(t('run.autoPaused.help'))).toBeTruthy();
    expect(screen.getByTestId('record-time')).toHaveTextContent('00:06');

    fireEvent.press(screen.getByRole('button', { name: t('run.resume') }));

    await expectStatus(t('run.searching'));
    expect(store.get(id)!.session).toMatchObject({ state: 'recording', segment: 1 });
  });

  it('7 · recovered after the app died: paused, with the notice and Resume', async () => {
    const { store, location } = renderScreen({
      prepare: (setup) => {
        withRecordingRun(setup);
        setup.location.running = false;
        setup.clock.now = at(600);
      },
    });

    expect(await screen.findByText(t('run.recovered.title'))).toBeTruthy();
    expect(screen.getByText(t('run.paused'))).toBeTruthy();
    expect(
      screen.getByText(t('run.recovered.body', { distance: '0.0 km', time: '00:06' })),
    ).toBeTruthy();
    expect(store.get(id)!.session.pauseReason).toBe('interrupted');

    fireEvent.press(screen.getByRole('button', { name: t('run.resume') }));

    // The new segment has no point yet: it says so until the first one arrives (#313, 1/1).
    await expectStatus(t('run.searching'));
    expect(location.starts).toBe(1);
    expect(store.get(id)!.session).toMatchObject({ state: 'recording', segment: 1 });
  });

  it('7 · recovered after a forced stop, although Android restored the location task', async () => {
    const { store, location } = renderScreen({
      runtime: createRuntimeOrigin(at(600)),
      prepare: (setup) => {
        withRecordingRun(setup);
        setup.clock.now = at(600);
      },
    });

    expect(await screen.findByTestId('record-recovered')).toBeTruthy();
    expect(screen.getByText(t('run.recovered.title'))).toBeTruthy();
    expect(store.get(id)!.session).toMatchObject({ state: 'paused', pauseReason: 'interrupted' });
    // The service and its notification come back only with Resume (Diana, #313).
    expect(location.starts).toBe(0);
    fireEvent.press(screen.getByRole('button', { name: t('run.resume') }));
    await waitFor(() => expect(location.starts).toBe(1));
  });

  it('7 · recovered when the task wrote first in the new process', async () => {
    const reopened = createRuntimeOrigin(at(600));
    renderScreen({
      runtime: reopened,
      prepare: (setup) => {
        withRecordingRun(setup);
        expect(
          processLocationBatch(setup.store, id, [fixAt(601, 9)], () => at(601), {
            runtime: reopened,
            isAppActive: () => true,
            maxGapS: RECOVERY_MAX_GAP_S,
          }),
        ).toMatchObject({ kind: 'interrupted' });
        setup.clock.now = at(605);
      },
    });

    expect(await screen.findByTestId('record-recovered')).toBeTruthy();
  });

  describe('cold start: P-08 opens before the app is active', () => {
    afterEach(() => jest.restoreAllMocks());

    it('starts the foreground service on the first change to active, once', async () => {
      const appState = fakeAppState();
      let isActive = false;
      const { location } = renderScreen({
        isAppActive: () => isActive,
        prepare: withRecordingRun,
      });
      await expectStatus(t('run.recording'));
      expect(location.starts).toBe(0);

      appState.change('background');
      expect(location.starts).toBe(0);

      isActive = true;
      appState.change('active');
      await waitFor(() => expect(location.starts).toBe(1));
      appState.change('background');
      appState.change('active');
      await expectStatus(t('run.recording'));
      expect(location.starts).toBe(1);
      // Only P-08's reload listener is left.
      expect(appState.listeners()).toBe(1);
    });

    it('removes the listener when P-08 closes first', async () => {
      const appState = fakeAppState();
      const { location, unmount } = renderScreen({
        isAppActive: () => false,
        prepare: withRecordingRun,
      });
      await expectStatus(t('run.recording'));
      unmount();

      expect(appState.listeners()).toBe(0);
      appState.change('active');
      expect(location.starts).toBe(0);
    });
  });

  it('8 · Finish asks first; keep recording changes nothing, confirm saves the run', async () => {
    const { store, location } = renderScreen({ prepare: withRecordingRun });
    await expectStatus(t('run.recording'));
    const versionBefore = store.get(id)!.version;

    fireEvent.press(screen.getByRole('button', { name: t('run.finish.action') }));
    expect(await screen.findByText(t('run.finish.confirm.title'))).toBeTruthy();
    expect(
      screen.getByText(t('run.finish.confirm.body', { distance: '0.0 km', time: '00:07' })),
    ).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: t('run.finish.confirm.cancel') }));
    await waitFor(() => expect(screen.queryByText(t('run.finish.confirm.title'))).toBeNull());
    expect(store.get(id)!.version).toBe(versionBefore);
    expect(store.get(id)!.session.state).toBe('recording');

    fireEvent.press(screen.getByRole('button', { name: t('run.finish.action') }));
    fireEvent.press(await screen.findByRole('button', { name: t('run.finish.confirm.ok') }));

    await expectStatus(t('run.ready'));
    expect(store.get(id)!.session.state).toBe('finished');
    expect(location.running).toBe(false);
  });

  it('reports the finished run once, and only after it is saved (CTZ-34)', async () => {
    const onFinished = jest.fn();
    const { store } = renderScreen({ prepare: withRecordingRun, onFinished });
    await expectStatus(t('run.recording'));

    fireEvent.press(screen.getByRole('button', { name: t('run.finish.action') }));
    expect(onFinished).not.toHaveBeenCalled();
    onFinished.mockImplementation((clientId: string) => {
      expect(store.get(clientId)?.session.state).toBe('finished');
    });
    fireEvent.press(await screen.findByRole('button', { name: t('run.finish.confirm.ok') }));

    await expectStatus(t('run.ready'));
    expect(onFinished.mock.calls).toEqual([[id]]);
  });

  it('shows the idle notice when there is no run (CTZ-34)', async () => {
    renderScreen({ idleNotice: <Text>pending uploads</Text> });
    await expectStatus(t('run.ready'));
    expect(screen.getByText('pending uploads')).toBeTruthy();
  });

  it('hides the idle notice while a run is in progress (CTZ-34)', async () => {
    renderScreen({ prepare: withRecordingRun, idleNotice: <Text>pending uploads</Text> });
    await expectStatus(t('run.recording'));
    expect(screen.queryByText('pending uploads')).toBeNull();
  });

  it('keeps every action at least 44 pt tall', async () => {
    renderScreen({ prepare: withRecordingRun });
    await expectStatus(t('run.recording'));

    for (const button of screen.getAllByRole('button')) {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(layout.minTouchTargetSize);
    }
  });
});

describe('P-08 texts in es.json', () => {
  const keys: TranslationKey[] = [
    'run.title',
    'run.ready',
    'run.searching',
    'run.noPermission.title',
    'run.noPermission.help',
    'run.noPermission.action',
    'run.recording',
    'run.paused',
    'run.autoPaused.title',
    'run.autoPaused.help',
    'run.distance',
    'run.time',
    'run.pace',
    'run.start',
    'run.pause',
    'run.resume',
    'run.finish.action',
    'run.finish.confirm.title',
    'run.finish.confirm.body',
    'run.finish.confirm.ok',
    'run.finish.confirm.cancel',
    'run.recovered.title',
    'run.recovered.body',
  ];

  it.each(keys)('%s exists', (key) => {
    expect(t(key)).not.toBe(key);
  });

  it('uses the approved texts', () => {
    expect(t('run.title')).toBe('Grabar');
    expect(t('run.noPermission.help')).toBe('Sin este permiso no podemos grabar tu carrera.');
    expect(t('run.recovered.body', { distance: '3.4 km', time: '24:18' })).toBe(
      'La app se cerró mientras grababas. Llevas 3.4 km en 24:18.',
    );
  });
});

describe('P-08 notifications row (CTZ-33, Diana, #247, 26/12)', () => {
  it.each(['undetermined', 'denied', 'blocked'] as const)(
    'shows it above «Iniciar carrera» when the permission is %s, and opens P-06',
    async (notifications) => {
      const { onOpenPermissions } = renderScreen({ notifications });

      const row = await screen.findByRole('button', { name: /^Activa las notificaciones/ });
      expect(row.props.accessibilityHint).toBe(t('run.notifications.hint'));
      expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(44);
      fireEvent.press(row);

      expect(onOpenPermissions).toHaveBeenCalledTimes(1);
    },
  );

  it('does not block starting a run, and hides while recording', async () => {
    const { store } = renderScreen({ notifications: 'denied' });
    await screen.findByTestId('record-notifications');

    fireEvent.press(screen.getByTestId('record-start'));

    await waitFor(() => expect(store.get(id)).not.toBeNull());
    await waitFor(() => expect(screen.queryByTestId('record-notifications')).toBeNull());
  });

  it.each(['granted', 'not_required'] as const)('hides it when %s', async (notifications) => {
    renderScreen({ notifications });
    await waitFor(() => expect(screen.getByTestId('record-start')).toBeEnabled());

    expect(screen.queryByTestId('record-notifications')).toBeNull();
  });

  it('hides it while the location permission is missing', async () => {
    renderScreen({ notifications: 'denied', permission: permission('denied') });
    await screen.findByTestId('record-permission');

    expect(screen.queryByTestId('record-notifications')).toBeNull();
  });
});
