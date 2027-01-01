import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import {
  ACTIVITY_PROCESSING_POLL_MS,
  ACTIVITY_SUMMARY_POLL_LIMIT_MS,
  apiClient,
  queryClient,
  type ActivityResponse,
  type ActivityRoute,
  type ActivitySplit,
} from '@/api';
import type { XpResponse } from '@/api/profile';
import { es } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import ActivityStackLayout from '../../app/activity/_layout';
import ActivitySummaryScreen from '../../app/activity/[id]/summary';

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

const RUN_ID = '4a1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e11';
const OTHER_RUNNER_ACTIVITY_ID = '4a1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e22';

const SESSION: AuthResponse = {
  accessToken: 'access-p09',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'refresh-p09',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: '01937c6a-4444-7000-8000-000000000009',
    email: 'corredor@terrun.test',
    displayName: 'Rowlis',
    handle: 'rowlis',
    isEmailVerified: true,
    role: 'runner',
  },
};

function makeActivity(overrides: Partial<ActivityResponse> & { id: string }): ActivityResponse {
  return {
    owner: { id: SESSION.user.id, displayName: 'Rowlis', handle: 'rowlis' },
    isOwner: true,
    type: 'run',
    title: 'Rodaje por el Mirador',
    description: null,
    visibility: 'public',
    status: 'processed',
    statusReason: null,
    startedAt: '2026-12-16T10:00:00Z',
    endedAt: '2026-12-16T10:30:00Z',
    elapsedTimeS: 1800,
    movingTimeS: 1740,
    distanceM: 5120,
    avgPaceSPerKm: 340,
    maxSpeedMps: 4.1,
    elevationGainM: 28,
    elevationLossM: 26,
    calories: 330,
    newZones: 2,
    xpEarned: 145,
    shoeId: null,
    device: null,
    appVersion: null,
    createdAt: '2026-12-16T10:30:05Z',
    processedAt: '2026-12-16T10:30:08Z',
    territory: {
      zones: [
        { h3: '895f5e716bbffff', cellMask: 31, cellsVisited: 5, isNewConquest: true },
        { h3: '895f5e716b3ffff', cellMask: 63, cellsVisited: 6, isNewConquest: true },
        { h3: '895f5e716afffff', cellMask: 3, cellsVisited: 2, isNewConquest: false },
      ],
    },
    ...overrides,
  };
}

const XP_SUMMARY: XpResponse = {
  level: 3,
  totalXp: 645,
  currentLevelXp: 500,
  nextLevelXp: 900,
  items: [],
  nextCursor: null,
};

const SPLITS: ActivitySplit[] = [
  {
    number: 1,
    distanceM: 1000,
    durationS: 340,
    paceSPerKm: 340,
    elevationM: 6,
  },
];

const ROUTE: ActivityRoute = {
  type: 'Feature',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-69.93, 18.47],
      [-69.935, 18.475],
    ],
  },
  properties: {
    isTrimmed: false,
    trimM: 0,
  },
};

function renderSummaryApp(initialUrl: string) {
  return renderRouter(
    {
      _layout: RootLayout,
      index: () => <Text testID="index-screen">Index</Text>,
      '(auth)/_layout': AuthLayout,
      '(auth)/welcome': () => <Text testID="welcome-screen">Bienvenida</Text>,
      '(auth)/login': () => <Text testID="login-screen">Login</Text>,
      '(auth)/register': () => <Text testID="register-screen">Registro</Text>,
      '(auth)/forgot-password': () => <Text testID="forgot-screen">Forgot</Text>,
      '(auth)/verify-email': () => <Text testID="verify-email-screen">Verify</Text>,
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/map': () => <Text testID="map-screen">Mapa</Text>,
      'activity/_layout': ActivityStackLayout,
      'activity/[id]/index': () => <Text testID="detail-screen">Detalle P-11</Text>,
      'activity/[id]/summary': ActivitySummaryScreen,
    },
    { initialUrl },
  );
}

describe('P-09 ActivitySummaryScreen (CTZ-34, RF-18)', () => {
  let getSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
    getSpy = jest.spyOn(apiClient, 'get');
  });

  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('redirects unauthenticated and expired deep links with zero API calls', async () => {
    const anonView = renderSummaryApp(`/activity/${RUN_ID}/summary`);
    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });
    expect(getSpy).not.toHaveBeenCalled();
    anonView.unmount();

    await act(async () => {
      await sessionStore.getState().clearSession('expired');
    });
    const expiredView = renderSummaryApp(`/activity/${RUN_ID}/summary`);
    await waitFor(() => {
      expect(screen.getByTestId('login-screen')).toBeTruthy();
    });
    expect(getSpy).not.toHaveBeenCalled();
    expiredView.unmount();
  });

  it('rejects malformed or path-traversal activity IDs with zero API calls', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });

    const view = renderSummaryApp('/activity/..%2Fadmin/summary');

    expect(await screen.findByTestId('activity-summary-not-found')).toBeTruthy();
    expect(getSpy).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('activity-summary-map-button'));
    expect(await screen.findByTestId('map-screen')).toBeTruthy();
    view.unmount();
  });

  it('blocks summary access for another runner activity without calling /me/xp, /splits or /route', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });

    getSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/activities/${OTHER_RUNNER_ACTIVITY_ID}`) {
        return makeActivity({
          id: OTHER_RUNNER_ACTIVITY_ID,
          isOwner: false,
          owner: {
            id: '01937c6a-9999-7000-8000-999999999999',
            displayName: 'Otro',
            handle: 'otro',
          },
        });
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    const view = renderSummaryApp(`/activity/${OTHER_RUNNER_ACTIVITY_ID}/summary`);

    expect(await screen.findByTestId('activity-summary-not-found')).toBeTruthy();
    expect(getSpy).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('polls GET /activities/{id} from pending -> processing -> processed, refreshes XP and renders XpProgressBar + the zones', async () => {
    jest.useFakeTimers();
    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });

    let activityReads = 0;
    getSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/activities/${RUN_ID}`) {
        activityReads += 1;
        if (activityReads === 1) {
          return makeActivity({
            id: RUN_ID,
            status: 'pending',
            distanceM: null,
            movingTimeS: null,
            elapsedTimeS: null,
            avgPaceSPerKm: null,
            newZones: 0,
            xpEarned: 0,
            territory: null,
          });
        }
        if (activityReads === 2) {
          return makeActivity({
            id: RUN_ID,
            status: 'processing',
            distanceM: null,
            movingTimeS: null,
            elapsedTimeS: null,
            avgPaceSPerKm: null,
            newZones: 0,
            xpEarned: 0,
            territory: null,
          });
        }
        return makeActivity({ id: RUN_ID, status: 'processed' });
      }
      if (path === '/api/v1/me/xp') {
        return XP_SUMMARY;
      }
      if (path === `/api/v1/activities/${RUN_ID}/splits`) {
        return SPLITS;
      }
      if (path === `/api/v1/activities/${RUN_ID}/route`) {
        return ROUTE;
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    const view = renderSummaryApp(`/activity/${RUN_ID}/summary`);

    // 1. Starts in pending: polling card shown, no /me/xp or /splits fetched yet
    expect(await screen.findByTestId('activity-summary-processing')).toBeTruthy();
    expect(getSpy).toHaveBeenCalledTimes(1);

    // 2. First poll -> processing
    await act(async () => {
      jest.advanceTimersByTime(ACTIVITY_PROCESSING_POLL_MS);
    });
    expect(activityReads).toBe(2);
    expect(screen.getByTestId('activity-summary-processing')).toBeTruthy();

    // 3. Second poll -> processed: stops polling and renders metrics, XpProgressBar and newZones slot
    await act(async () => {
      jest.advanceTimersByTime(ACTIVITY_PROCESSING_POLL_MS);
    });

    expect(await screen.findByTestId('activity-summary-header')).toBeTruthy();
    expect(await screen.findByTestId('activity-summary-xp')).toBeTruthy();
    expect(screen.getByTestId('activity-summary-xp-earned-badge')).toBeTruthy();
    expect(screen.getByTestId('activity-summary-territory-card')).toBeTruthy();
    expect(screen.getByTestId('activity-summary-new-zones-count').props.children).toBe(
      'Zonas nuevas conquistadas: 2',
    );
    expect(screen.getByTestId('activity-summary-visited-zones-count').props.children).toBe(
      'Zonas recorridas en esta actividad: 3',
    );
    expect(await screen.findByTestId('activity-route-summary')).toBeTruthy();

    // Verify polling stops once processed
    const callsAfterProcessed = activityReads;
    await act(async () => {
      jest.advanceTimersByTime(ACTIVITY_PROCESSING_POLL_MS * 2);
    });
    expect(activityReads).toBe(callsAfterProcessed);

    // Zones of the activity, the conquered ones first, and each one opens its detail
    fireEvent.press(screen.getByTestId('activity-summary-territory-card'));
    expect(screen.getByTestId('activity-zones-sheet')).toBeTruthy();
    expect(screen.getByTestId('activity-zone-1')).toHaveTextContent(/^Zona conquistada/);
    fireEvent.press(screen.getByTestId('activity-zones-sheet-close'));

    // Navigate to full P-11 detail
    fireEvent.press(screen.getByTestId('activity-summary-detail-button'));
    expect(await screen.findByTestId('detail-screen')).toBeTruthy();
    view.unmount();
  });

  it('displays localized Spanish notice for in_review activities without leaking raw statusReason codes', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });

    getSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/activities/${RUN_ID}`) {
        return makeActivity({
          id: RUN_ID,
          status: 'in_review',
          statusReason: 'INTERNAL_RAW_ANTICHEAT_RULE_99',
          newZones: 0,
          xpEarned: 0,
          territory: null,
        });
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    const view = renderSummaryApp(`/activity/${RUN_ID}/summary`);

    const notice = await screen.findByTestId('activity-summary-status-notice');
    expect(notice).toBeTruthy();
    expect(screen.queryByText(/INTERNAL_RAW_ANTICHEAT_RULE_99/)).toBeNull();
    expect(notice).toHaveTextContent(es.activities.statusReason.unknown);
    expect(screen.queryByTestId('activity-summary-xp-card')).toBeNull();
    expect(screen.queryByTestId('activity-summary-territory-card')).toBeNull();
    expect(screen.getByTestId('activity-summary-heading')).toHaveTextContent(
      'Actividad en revisión',
    );
    view.unmount();
  });

  it.each([
    ['rejected', 'Actividad rechazada'],
    ['failed', 'No pudimos procesar tu actividad'],
  ] as const)(
    'shows the "%s" heading and hides the territory card',
    async (status, expectedHeading) => {
      await act(async () => {
        await sessionStore.getState().setSession(SESSION);
      });
      getSpy.mockImplementation(async (path: string) => {
        if (path === `/api/v1/activities/${RUN_ID}`) {
          return makeActivity({
            id: RUN_ID,
            status,
            statusReason: 'anticheat',
            newZones: 0,
            xpEarned: 0,
            territory: null,
          });
        }
        throw new Error(`Unexpected call: ${path}`);
      });

      const view = renderSummaryApp(`/activity/${RUN_ID}/summary`);

      expect(await screen.findByTestId('activity-summary-heading')).toHaveTextContent(
        expectedHeading,
      );
      expect(screen.queryByTestId('activity-summary-territory-card')).toBeNull();
      expect(screen.queryByText(/a pie/)).toBeNull();
      view.unmount();
    },
  );

  it('says "Actividad completada" with the territory card only when processed', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });
    getSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/activities/${RUN_ID}`) {
        return makeActivity({ id: RUN_ID });
      }
      if (path === '/api/v1/me/xp') {
        return XP_SUMMARY;
      }
      if (path === `/api/v1/activities/${RUN_ID}/splits`) {
        return SPLITS;
      }
      if (path === `/api/v1/activities/${RUN_ID}/route`) {
        return ROUTE;
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    const view = renderSummaryApp(`/activity/${RUN_ID}/summary`);

    expect(await screen.findByTestId('activity-summary-heading')).toHaveTextContent(
      'Actividad completada',
    );
    expect(screen.getByTestId('activity-summary-territory-card')).toBeTruthy();
    view.unmount();
  });

  it('stops polling after the limit and tells the runner the activity is still queued', async () => {
    jest.useFakeTimers();
    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });

    let activityReads = 0;
    getSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/activities/${RUN_ID}`) {
        activityReads += 1;
        return makeActivity({
          id: RUN_ID,
          status: 'pending',
          distanceM: null,
          movingTimeS: null,
          elapsedTimeS: null,
          avgPaceSPerKm: null,
          newZones: 0,
          xpEarned: 0,
          territory: null,
        });
      }
      throw new Error(`Unexpected call: ${path}`);
    });

    const view = renderSummaryApp(`/activity/${RUN_ID}/summary`);
    expect(await screen.findByTestId('activity-summary-processing')).toBeTruthy();
    expect(screen.getByText('Actividad registrada')).toBeTruthy();

    // Each poll is scheduled only after the previous fetch resolves, so advance one tick at a time
    const ticksToLimit = ACTIVITY_SUMMARY_POLL_LIMIT_MS / ACTIVITY_PROCESSING_POLL_MS + 2;
    for (let tick = 0; tick < ticksToLimit; tick += 1) {
      await act(async () => {
        jest.advanceTimersByTime(ACTIVITY_PROCESSING_POLL_MS);
      });
    }
    const readsAtLimit = activityReads;
    expect(screen.getByTestId('activity-summary-processing-body')).toHaveTextContent(
      'Sigue en cola; la verás en tu historial cuando esté lista.',
    );

    for (let tick = 0; tick < 6; tick += 1) {
      await act(async () => {
        jest.advanceTimersByTime(ACTIVITY_PROCESSING_POLL_MS);
      });
    }
    expect(activityReads).toBe(readsAtLimit);
    expect(readsAtLimit).toBeLessThanOrEqual(
      ACTIVITY_SUMMARY_POLL_LIMIT_MS / ACTIVITY_PROCESSING_POLL_MS + 2,
    );
    view.unmount();
  });
});
