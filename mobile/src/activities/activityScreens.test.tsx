import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { Slot, useRouter } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Pressable, Text } from 'react-native';

import {
  queryClient,
  type ActivityListItem,
  type ActivityResponse,
  type ActivityRoute,
  type ActivitySplit,
} from '@/api';
import { es } from '@/i18n';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import ActivityStackLayout from '../../app/activity/_layout';
import EditActivityScreen from '../../app/activity/[id]/edit';
import ActivityDetailScreen from '../../app/activity/[id]/index';
import ProfileStackLayout from '../../app/profile/_layout';
import ActivityHistoryScreen from '../../app/profile/activities';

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

const RUN_ID = '3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01';
const WALK_ID = '3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e02';
const REVIEW_ID = '3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e03';
const OTHER_ID = '3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e04';
const MOCK_PAGE_SIZE = 2;

const SESSION: AuthResponse = {
  accessToken: 'access-activities',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'refresh-activities',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: '01937c6a-4444-7000-8000-000000000004',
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
    title: null,
    description: null,
    visibility: 'public',
    status: 'processed',
    statusReason: null,
    startedAt: '2026-12-01T10:00:00Z',
    endedAt: '2026-12-01T10:30:00Z',
    elapsedTimeS: 1800,
    movingTimeS: 1750,
    distanceM: 5230.4,
    avgPaceSPerKm: 335,
    maxSpeedMps: 4.2,
    elevationGainM: 31,
    elevationLossM: 28,
    calories: 340,
    newZones: 1,
    xpEarned: 120,
    shoeId: null,
    device: null,
    appVersion: null,
    createdAt: '2026-12-01T10:31:00Z',
    processedAt: '2026-12-01T10:31:05Z',
    territory: null,
    ...overrides,
  };
}

function toListItem(activity: ActivityResponse): ActivityListItem {
  return {
    id: activity.id,
    type: activity.type,
    title: activity.title,
    visibility: activity.visibility,
    status: activity.status,
    statusReason: activity.statusReason,
    startedAt: activity.startedAt,
    endedAt: activity.endedAt,
    distanceM: activity.distanceM,
    movingTimeS: activity.movingTimeS,
    avgPaceSPerKm: activity.avgPaceSPerKm,
    elevationGainM: activity.elevationGainM,
    calories: activity.calories,
    newZones: activity.newZones,
  };
}

const SPLITS: ActivitySplit[] = [
  { number: 1, distanceM: 1000, durationS: 335, paceSPerKm: 335, elevationM: 6 },
  { number: 2, distanceM: 1000, durationS: 330, paceSPerKm: 330, elevationM: null },
  { number: 3, distanceM: 230.4, durationS: 80, paceSPerKm: 347, elevationM: 2 },
];

const ROUTE: ActivityRoute = {
  type: 'Feature',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-69.9, 18.4],
      [-69.91, 18.41],
      [-69.92, 18.42],
    ],
  },
  properties: { isTrimmed: false, trimM: 0 },
};

type RecordedRequest = {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
};

type FakeServer = {
  activities: ActivityResponse[];
  requests: RecordedRequest[];
  failHistory: boolean;
  route?: ActivityRoute;
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

function problem(status: number, code: string): Response {
  return json(status, { status, code, traceId: 'trace-test' });
}

function installFakeServer(server: FakeServer): void {
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    server.requests.push({ method, path: url.pathname, query: url.searchParams, body });

    if (url.pathname === '/api/v1/me/activities' && method === 'GET') {
      if (server.failHistory) {
        return problem(500, 'INTERNAL_ERROR');
      }
      const type = url.searchParams.get('type');
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      const matching = server.activities
        .filter((activity) => (type ? activity.type === type : true))
        .filter((activity) => (from ? activity.startedAt >= from : true))
        .filter((activity) => (to ? activity.startedAt < to : true))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      const start = Number.parseInt(url.searchParams.get('cursor') ?? '0', 10);
      const items = matching.slice(start, start + MOCK_PAGE_SIZE).map(toListItem);
      const next = start + MOCK_PAGE_SIZE;
      return json(200, { items, nextCursor: next < matching.length ? String(next) : null });
    }

    const detailMatch = /^\/api\/v1\/activities\/([^/]+)(\/splits|\/route)?$/.exec(url.pathname);
    if (detailMatch) {
      const activity = server.activities.find((candidate) => candidate.id === detailMatch[1]);
      if (!activity) {
        return problem(404, 'NOT_FOUND');
      }
      if (detailMatch[2] === '/splits') {
        return json(200, SPLITS);
      }
      if (detailMatch[2] === '/route') {
        return json(200, server.route ?? ROUTE);
      }
      if (method === 'PATCH') {
        Object.assign(activity, body as Partial<ActivityResponse>);
        return json(200, activity);
      }
      if (method === 'DELETE') {
        server.activities = server.activities.filter((candidate) => candidate.id !== activity.id);
        return new Response(null, { status: 204 });
      }
      return json(200, activity);
    }

    return problem(404, 'NOT_FOUND');
  }) as typeof fetch;
}

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': () => <Text>Bienvenida</Text>,
  '(auth)/login': () => <Text>Login</Text>,
  '(auth)/register': () => <Text>Registro</Text>,
  '(auth)/verify-email': () => <Text>Verificar</Text>,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text>Mapa</Text>,
  '(tabs)/feed': () => <Text testID="feed-destination">Muro</Text>,
  '(tabs)/profile': () => <Text>Mi perfil</Text>,
  notifications: () => <Text testID="notifications-destination">Notificaciones</Text>,
  'profile/_layout': ProfileStackLayout,
  'profile/activities': ActivityHistoryScreen,
  'activity/_layout': ActivityStackLayout,
  'activity/[id]/index': ActivityDetailScreen,
  'activity/[id]/edit': EditActivityScreen,
};

function makeServer(activities?: ActivityResponse[]): FakeServer {
  return {
    activities: activities ?? [
      makeActivity({ id: RUN_ID, title: 'Rodaje suave', description: 'Piernas pesadas' }),
      makeActivity({
        id: WALK_ID,
        type: 'walk',
        startedAt: '2026-11-28T10:00:00Z',
        endedAt: '2026-11-28T10:40:00Z',
        distanceM: 2100,
        movingTimeS: 1500,
        avgPaceSPerKm: 714,
        newZones: 0,
      }),
      makeActivity({
        id: REVIEW_ID,
        type: 'jog',
        status: 'in_review',
        statusReason: 'anticheat',
        startedAt: '2026-11-20T10:00:00Z',
        endedAt: '2026-11-20T10:20:00Z',
      }),
    ],
    requests: [],
    failHistory: false,
  };
}

async function signIn(): Promise<void> {
  await act(async () => {
    await sessionStore.getState().setSession(SESSION);
  });
}

function requestsTo(server: FakeServer, method: string, pathPattern: RegExp): RecordedRequest[] {
  return server.requests.filter(
    (request) => request.method === method && pathPattern.test(request.path),
  );
}

/** Chooses a date with the wheels of the filter sheet, which move one step per action. */
function pickDate(field: string, year: number, month: string, day: number): void {
  fireEvent.press(screen.getByTestId(field));
  const turn = (wheel: string, target: string) => {
    const shown = () => screen.getByTestId(`history-date-${wheel}`).props.accessibilityValue.text;
    const step = (actionName: string) =>
      fireEvent(screen.getByTestId(`history-date-${wheel}`), 'accessibilityAction', {
        nativeEvent: { actionName },
      });
    for (let steps = 0; steps < 31; steps += 1) {
      step('decrement');
    }
    for (let steps = 0; steps < 31 && shown() !== target; steps += 1) {
      step('increment');
    }
    expect(shown()).toBe(target);
  };
  turn('year', String(year));
  turn('month', month);
  turn('day', String(day));
  fireEvent.press(screen.getByTestId('history-date-done'));
}

describe('CTZ-35 activity screens with the real router (P-10, P-11, P-12)', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false, staleTime: 30_000 } });
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  describe('P-10 history', () => {
    it('lists the first page, loads the next one with the cursor and marks the end of the history', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });

      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();
      });
      expect(screen.getByText('Rodaje suave')).toBeTruthy();
      expect(screen.getByTestId(`activity-item-${WALK_ID}`)).toBeTruthy();
      expect(screen.queryByTestId(`activity-item-${REVIEW_ID}`)).toBeNull();
      expect(screen.getByText('5.2 km')).toBeTruthy();
      expect(screen.getByText('5:35 /km')).toBeTruthy();

      await act(async () => {
        fireEvent.press(screen.getByTestId('history-load-more-button'));
      });

      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${REVIEW_ID}`)).toBeTruthy();
      });
      expect(screen.getByText(es.activities.status.in_review)).toBeTruthy();
      expect(screen.getByTestId('history-end-of-list')).toBeTruthy();

      const listCalls = requestsTo(server, 'GET', /^\/api\/v1\/me\/activities$/);
      expect(listCalls).toHaveLength(2);
      expect(listCalls[0]!.query.get('cursor')).toBeNull();
      expect(listCalls[1]!.query.get('cursor')).toBe(String(MOCK_PAGE_SIZE));

      view.unmount();
    });

    it('filters by type and by date range, then clears the filters', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();
      });

      fireEvent.press(screen.getByTestId('history-filters-button'));
      fireEvent.press(screen.getByTestId('history-type-walk'));
      pickDate('history-from-field', 2026, 'noviembre', 27);
      pickDate('history-to-field', 2026, 'noviembre', 28);
      await act(async () => {
        fireEvent.press(screen.getByTestId('history-apply-button'));
      });

      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${WALK_ID}`)).toBeTruthy();
      });
      expect(screen.queryByTestId(`activity-item-${RUN_ID}`)).toBeNull();

      const filtered = requestsTo(server, 'GET', /^\/api\/v1\/me\/activities$/).at(-1)!;
      expect(filtered.query.get('type')).toBe('walk');
      expect(filtered.query.get('from')).toBe('2026-11-27T04:00:00.000Z');
      expect(filtered.query.get('to')).toBe('2026-11-29T04:00:00.000Z');
      expect(screen.getByTestId('history-active-filters')).toHaveTextContent(
        'Caminata · desde 27 nov 2026 · hasta 28 nov 2026',
      );

      await act(async () => {
        fireEvent.press(screen.getByTestId('history-remove-filters'));
      });
      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();
      });

      view.unmount();
    });

    it('blocks a reversed range with a Spanish message and shows the filtered empty state', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();
      });
      const callsBefore = server.requests.length;

      fireEvent.press(screen.getByTestId('history-filters-button'));
      pickDate('history-from-field', 2026, 'diciembre', 20);
      pickDate('history-to-field', 2026, 'diciembre', 10);
      await act(async () => {
        fireEvent.press(screen.getByTestId('history-apply-button'));
      });
      expect(screen.getByText(es.activities.filters.dateRangeError)).toBeTruthy();
      expect(server.requests.length).toBe(callsBefore);

      fireEvent.press(screen.getByTestId('history-to-field'));
      fireEvent.press(screen.getByTestId('history-date-remove'));
      await act(async () => {
        fireEvent.press(screen.getByTestId('history-apply-button'));
      });
      await waitFor(() => {
        expect(screen.getByTestId('history-empty')).toBeTruthy();
      });
      expect(screen.getByText(es.activities.history.emptyFiltered)).toBeTruthy();

      view.unmount();
    });

    it('shows the empty state without filters, and a retryable error when the server fails', async () => {
      const server = makeServer([]);
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByText(es.activities.history.emptyAll)).toBeTruthy();
      });
      view.unmount();

      queryClient.clear();
      const failing = makeServer();
      failing.failHistory = true;
      installFakeServer(failing);

      const failingView = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByTestId('history-error')).toBeTruthy();
      });

      failing.failHistory = false;
      await act(async () => {
        fireEvent.press(screen.getByTestId('history-retry-button'));
      });
      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();
      });

      failingView.unmount();
    });

    it('does not call the API for a deep link without a session', async () => {
      const server = makeServer();
      installFakeServer(server);

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });

      await waitFor(() => {
        expect(view.getPathname()).toBe('/welcome');
      });
      expect(requestsTo(server, 'GET', /\/api\/v1\/me\/activities/)).toHaveLength(0);

      view.unmount();
    });
  });

  describe('P-11 detail', () => {
    it('opens from the history and shows the official metrics, splits and route exactly as the API sends them', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(screen.getByTestId(`activity-item-${RUN_ID}`));
      });
      await waitFor(() => {
        expect(view.getPathname()).toBe(`/activity/${RUN_ID}`);
      });
      await waitFor(() => {
        expect(screen.getByTestId('activity-metric-distance')).toBeTruthy();
      });

      expect(screen.getByTestId('activity-title')).toHaveTextContent('Rodaje suave');
      expect(screen.getByTestId('activity-description')).toHaveTextContent('Piernas pesadas');
      expect(screen.getByTestId('activity-metric-distance')).toHaveTextContent('5.2 km');
      expect(screen.getByTestId('activity-metric-moving-time-value')).toHaveTextContent('29:10');
      expect(screen.getByTestId('activity-metric-elapsed-time-value')).toHaveTextContent('30:00');
      expect(screen.getByTestId('activity-metric-pace-value')).toHaveTextContent('5:35 /km');
      expect(screen.getByTestId('activity-metric-max-speed-value')).toHaveTextContent('15.1 km/h');
      expect(screen.getByTestId('activity-metric-elevation-gain-value')).toHaveTextContent('31 m');
      expect(screen.getByTestId('activity-metric-calories-value')).toHaveTextContent('340 kcal');
      expect(screen.getByTestId('activity-metric-new-zones')).toHaveTextContent('1 zona');
      expect(screen.getByTestId('activity-metric-xp')).toHaveTextContent('+120 XP');

      await waitFor(() => {
        expect(screen.getByTestId('activity-split-3')).toBeTruthy();
      });
      const firstSplit = within(screen.getByTestId('activity-split-1'));
      expect(firstSplit.getByText('1.0 km')).toBeTruthy();
      expect(firstSplit.getByText('5 min 35 s')).toBeTruthy();
      expect(firstSplit.getByText('5:35 /km')).toBeTruthy();
      expect(firstSplit.getByText('6 m')).toBeTruthy();
      expect(
        within(screen.getByTestId('activity-split-2')).getByText(es.activities.noValue),
      ).toBeTruthy();
      expect(within(screen.getByTestId('activity-split-3')).getByText('0.2 km')).toBeTruthy();
      await waitFor(() => {
        expect(screen.getByTestId('activity-route-summary')).toHaveTextContent(
          'Ruta registrada con 3 puntos.',
        );
      });

      view.unmount();
    });

    it('hides edit controls from a runner who does not own the activity', async () => {
      const server = makeServer([
        makeActivity({ id: OTHER_ID, isOwner: false, title: 'De otra persona' }),
      ]);
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: `/activity/${OTHER_ID}` });

      await waitFor(() => {
        expect(screen.getByTestId('activity-title')).toHaveTextContent('De otra persona');
      });
      expect(screen.queryByTestId('activity-edit-button')).toBeNull();

      view.unmount();
    });

    it('returns to Muro via router.back() when another runner activity is opened from Feed (DEF-005)', async () => {
      const server = makeServer([
        makeActivity({ id: OTHER_ID, isOwner: false, title: 'Carrera del muro' }),
      ]);
      installFakeServer(server);
      await signIn();

      let feedMountCount = 0;

      function FeedLauncher(): React.JSX.Element {
        const router = useRouter();
        React.useEffect(() => {
          feedMountCount += 1;
        }, []);

        return (
          <Pressable
            testID="feed-open-other-activity"
            onPress={() =>
              router.push({ pathname: '/activity/[id]', params: { id: OTHER_ID, from: 'feed' } })
            }
          >
            <Text testID="feed-destination">Muro</Text>
          </Pressable>
        );
      }

      const view = renderRouter(
        {
          ...routes,
          '(tabs)/feed': FeedLauncher,
        },
        { initialUrl: '/(tabs)/feed' },
      );

      expect(await screen.findByTestId('feed-open-other-activity')).toBeTruthy();
      expect(feedMountCount).toBe(1);

      await act(async () => {
        fireEvent.press(screen.getByTestId('feed-open-other-activity'));
      });

      await waitFor(() => {
        expect(screen.getByTestId('activity-title')).toHaveTextContent('Carrera del muro');
      });
      // Must say «Volver» (not «Volver al historial») and return to /(tabs)/feed instead of empty history
      expect(screen.getByLabelText('Volver')).toBeTruthy();
      expect(screen.queryByLabelText('Volver al historial')).toBeNull();

      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-back-button'));
      });

      await screen.findByTestId('feed-destination');
      expect(view.getPathname()).toBe('/feed');
      expect(feedMountCount).toBe(1);
      view.unmount();

      // Direct entry with ?from=feed (no back stack) falls back to /(tabs)/feed; untrusted ?from= falls back to history
      const directFeedView = renderRouter(routes, {
        initialUrl: `/activity/${OTHER_ID}?from=feed`,
      });
      await waitFor(() => expect(screen.getByLabelText('Volver')).toBeTruthy());
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-back-button'));
      });
      await screen.findByTestId('feed-destination');
      expect(directFeedView.getPathname()).toBe('/feed');
      directFeedView.unmount();

      const untrustedFromView = renderRouter(routes, {
        initialUrl: `/activity/${OTHER_ID}?from=https://evil.example`,
      });
      await waitFor(() => expect(screen.getByLabelText('Volver al historial')).toBeTruthy());
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-back-button'));
      });
      await waitFor(() => expect(untrustedFromView.getPathname()).toBe('/profile/activities'));
      untrustedFromView.unmount();
    });

    it('says that a short route of someone else is hidden, not missing (D-29)', async () => {
      const server = makeServer([makeActivity({ id: OTHER_ID, isOwner: false })]);
      server.route = { ...ROUTE, geometry: null, properties: { isTrimmed: true, trimM: 200 } };
      installFakeServer(server);
      await signIn();
      renderRouter(routes, { initialUrl: `/activity/${OTHER_ID}` });

      expect(await screen.findByText('Esta ruta está oculta por privacidad.')).toBeTruthy();
    });

    it('explains an activity that is still processing and does not ask for splits or route yet', async () => {
      const server = makeServer([
        makeActivity({
          id: RUN_ID,
          status: 'pending',
          distanceM: null,
          movingTimeS: null,
          elapsedTimeS: null,
          avgPaceSPerKm: null,
          maxSpeedMps: null,
          elevationGainM: null,
          elevationLossM: null,
          calories: null,
          processedAt: null,
        }),
      ]);
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: `/activity/${RUN_ID}` });

      await waitFor(() => {
        expect(screen.getByTestId('activity-status-notice')).toHaveTextContent(
          es.activities.detail.processingNotice,
        );
      });
      expect(screen.getByTestId('activity-metric-distance')).toHaveTextContent(
        es.activities.noValue,
      );
      expect(screen.queryByTestId('activity-splits-table')).toBeNull();
      expect(requestsTo(server, 'GET', /\/(splits|route)$/)).toHaveLength(0);

      view.unmount();
    });

    it('explains an activity under review in Spanish without raw technical codes', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: `/activity/${REVIEW_ID}` });

      await waitFor(() => {
        expect(screen.getByTestId('activity-status-notice')).toBeTruthy();
      });
      expect(screen.getByTestId('activity-status-notice')).toHaveTextContent(
        `${es.activities.status.in_review}. ${es.activities.statusReason.anticheat}`,
      );
      expect(screen.queryByText(/anticheat/)).toBeNull();

      view.unmount();
    });

    it('shows "not found" for a missing activity and never calls the API for a malformed id', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const missing = renderRouter(routes, {
        initialUrl: '/activity/3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4eff',
      });
      await waitFor(() => {
        expect(screen.getByTestId('activity-not-found')).toBeTruthy();
      });
      missing.unmount();

      server.requests.length = 0;
      queryClient.clear();
      const malformed = renderRouter(routes, { initialUrl: '/activity/not-a-uuid' });
      await waitFor(() => {
        expect(screen.getByTestId('activity-not-found')).toBeTruthy();
      });
      expect(
        server.requests.filter((request) => request.path.startsWith('/api/v1/activities')),
      ).toEqual([]);

      malformed.unmount();
    });
  });

  describe('P-12 edit and delete', () => {
    it('sends only the changed fields, returns to the detail and refreshes the history', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByText('Rodaje suave')).toBeTruthy();
      });
      await act(async () => {
        fireEvent.press(screen.getByTestId(`activity-item-${RUN_ID}`));
      });
      await waitFor(() => {
        expect(screen.getByTestId('activity-edit-button')).toBeTruthy();
      });
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-edit-button'));
      });
      await waitFor(() => {
        expect(view.getPathname()).toBe(`/activity/${RUN_ID}/edit`);
      });
      await waitFor(() => {
        expect(screen.getByDisplayValue('Rodaje suave')).toBeTruthy();
      });

      fireEvent.changeText(screen.getByTestId('activity-edit-title-input'), 'Rodaje con amigos');
      fireEvent.press(screen.getByTestId('activity-edit-visibility-private'));
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-edit-save-button'));
      });

      await waitFor(() => {
        expect(view.getPathname()).toBe(`/activity/${RUN_ID}`);
      });
      expect(requestsTo(server, 'PATCH', /\/activities\//)).toHaveLength(1);
      expect(requestsTo(server, 'PATCH', /\/activities\//)[0]!.body).toEqual({
        title: 'Rodaje con amigos',
        visibility: 'private',
      });
      await waitFor(() => {
        expect(screen.getByTestId('activity-title')).toHaveTextContent('Rodaje con amigos');
      });

      // The history must show the new title when the runner goes back
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-back-button'));
      });
      await waitFor(() => {
        expect(screen.getByText('Rodaje con amigos')).toBeTruthy();
      });

      view.unmount();
    });

    it('does not call PATCH when nothing changed or when a limit is exceeded', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: `/activity/${RUN_ID}/edit` });
      await waitFor(() => {
        expect(screen.getByDisplayValue('Rodaje suave')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-edit-save-button'));
      });
      expect(screen.getByText(es.activities.edit.noChangesBanner)).toBeTruthy();

      fireEvent.changeText(screen.getByTestId('activity-edit-title-input'), 'x'.repeat(81));
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-edit-save-button'));
      });
      expect(screen.getByText(es.activities.edit.validation.titleTooLong)).toBeTruthy();
      expect(requestsTo(server, 'PATCH', /\/activities\//)).toHaveLength(0);

      view.unmount();
    });

    it('lists "followers" visibility only when the activity already has it', async () => {
      const server = makeServer([makeActivity({ id: RUN_ID, visibility: 'followers' })]);
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: `/activity/${RUN_ID}/edit` });
      await waitFor(() => {
        expect(screen.getByTestId('activity-edit-visibility-followers')).toBeTruthy();
      });
      view.unmount();

      queryClient.clear();
      const plain = makeServer();
      installFakeServer(plain);
      const plainView = renderRouter(routes, { initialUrl: `/activity/${RUN_ID}/edit` });
      await waitFor(() => {
        expect(screen.getByTestId('activity-edit-visibility-public')).toBeTruthy();
      });
      expect(screen.queryByTestId('activity-edit-visibility-followers')).toBeNull();
      plainView.unmount();
    });

    it('blocks editing for a runner who does not own the activity', async () => {
      const server = makeServer([makeActivity({ id: OTHER_ID, isOwner: false })]);
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: `/activity/${OTHER_ID}/edit` });

      await waitFor(() => {
        expect(screen.getByTestId('activity-edit-not-owner')).toBeTruthy();
      });
      expect(screen.queryByTestId('activity-edit-save-button')).toBeNull();
      expect(screen.queryByTestId('activity-edit-delete-button')).toBeNull();
      expect(requestsTo(server, 'PATCH', /\/activities\//)).toHaveLength(0);

      view.unmount();
    });

    it('asks for confirmation before deleting, keeps the activity on cancel and removes it on confirm', async () => {
      const server = makeServer();
      installFakeServer(server);
      await signIn();

      const view = renderRouter(routes, { initialUrl: '/profile/activities' });
      await waitFor(() => {
        expect(screen.getByTestId(`activity-item-${WALK_ID}`)).toBeTruthy();
      });
      await act(async () => {
        fireEvent.press(screen.getByTestId(`activity-item-${WALK_ID}`));
      });
      await waitFor(() => {
        expect(screen.getByTestId('activity-edit-button')).toBeTruthy();
      });
      await act(async () => {
        fireEvent.press(screen.getByTestId('activity-edit-button'));
      });
      await waitFor(() => {
        expect(screen.getByTestId('activity-edit-delete-button')).toBeTruthy();
      });

      fireEvent.press(screen.getByTestId('activity-edit-delete-button'));
      expect(screen.getByText(es.activities.edit.deleteConfirmTitle)).toBeTruthy();
      expect(screen.getByText(es.activities.edit.deleteConfirmMessage)).toBeTruthy();

      // Cancelling never reaches the server
      fireEvent.press(screen.getByText(es.activities.edit.deleteCancelAction));
      expect(screen.queryByText(es.activities.edit.deleteConfirmTitle)).toBeNull();
      expect(requestsTo(server, 'DELETE', /\/activities\//)).toHaveLength(0);

      fireEvent.press(screen.getByTestId('activity-edit-delete-button'));
      await act(async () => {
        fireEvent.press(screen.getByText(es.activities.edit.deleteConfirmAction));
      });
      await waitFor(() => {
        expect(view.getPathname()).toBe('/profile/activities');
      });
      expect(requestsTo(server, 'DELETE', /\/activities\//)).toHaveLength(1);
      expect(requestsTo(server, 'DELETE', /\/activities\//)[0]!.path).toBe(
        `/api/v1/activities/${WALK_ID}`,
      );

      await waitFor(() => {
        expect(screen.queryByTestId(`activity-item-${WALK_ID}`)).toBeNull();
      });
      expect(screen.getByTestId(`activity-item-${RUN_ID}`)).toBeTruthy();

      view.unmount();
    });
  });
});
