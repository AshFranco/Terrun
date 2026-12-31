import { act, fireEvent } from '@testing-library/react-native';
import { Slot, useLocalSearchParams } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { queryClient, type LeaderboardResponse, type NeighborhoodSummary } from '@/api';
import { sessionStore, type AuthResponse } from '@/state';
import { colorPalettes } from '@/theme';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import LeaderboardsRoute from '../../app/leaderboards';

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

// The first render loads the router and the native module shims; on a cold cache (CI) it is slow.
jest.setTimeout(30_000);

const ME = '01937c6a-4444-7000-8000-000000000005';

const SESSION: AuthResponse = {
  accessToken: 'access-ranking',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'refresh-ranking',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: ME,
    email: 'jorge@terrun.test',
    displayName: 'Jorge',
    handle: 'jorge',
    isEmailVerified: true,
    role: 'runner',
  },
};

// Mock of GET /neighborhoods without bbox (Ashley's PR): the 6 neighborhoods, sorted by name.
const NEIGHBORHOODS: NeighborhoodSummary[] = [
  'Bella Vista',
  'Ensanche Piantini',
  'Gazcue',
  'Los Cacicazgos',
  'Naco',
  'Serrallés',
].map((name, index) => ({
  id: `6f1c0000-0000-5000-8000-00000000000${index + 1}`,
  name,
  slug: name.toLowerCase().replace(/\s+/g, '-'),
  ruler: null,
}));
const BELLA_VISTA = NEIGHBORHOODS[0]!;
const NACO = NEIGHBORHOODS[4]!;

function board(overrides: Partial<LeaderboardResponse> = {}): LeaderboardResponse {
  return {
    metric: 'zones_owned',
    period: 'week',
    scope: 'global',
    ref: null,
    periodStart: '2026-12-14T04:00:00Z',
    periodEnd: '2026-12-21T04:00:00Z',
    items: [
      { rank: 1, runner: { id: 'u-ana', handle: 'ana_corre' }, value: 24 },
      { rank: 2, runner: { id: 'u-luis', handle: 'luis.km' }, value: 21 },
      { rank: 3, runner: { id: 'u-marta', handle: 'marta' }, value: 19 },
      { rank: 4, runner: { id: 'u-pedro', handle: 'pedro_r' }, value: 17 },
    ],
    me: { rank: 14, value: 7 },
    ...overrides,
  };
}

type Requested = Record<string, string>;

type FakeServer = {
  /** Answer for each request; `'error'` fails it and `'hang'` never answers. */
  leaderboard: (query: Requested) => LeaderboardResponse | 'error' | 'hang';
  neighborhoods: 'ok' | 'error';
  requests: Requested[];
  neighborhoodCalls: string[];
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

function installFakeServer(server: FakeServer): void {
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/neighborhoods') {
      server.neighborhoodCalls.push(url.search);
      if (server.neighborhoods === 'error') {
        return json(500, { status: 500, code: 'INTERNAL_ERROR' });
      }
      return json(200, {
        type: 'FeatureCollection',
        features: [...NEIGHBORHOODS].reverse().map((properties) => ({
          type: 'Feature',
          geometry: { type: 'MultiPolygon', coordinates: [] },
          properties,
        })),
      });
    }
    if (url.pathname === '/api/v1/leaderboards') {
      const query = Object.fromEntries(url.searchParams);
      server.requests.push(query);
      const answer = server.leaderboard(query);
      if (answer === 'hang') {
        return new Promise<Response>(() => undefined);
      }
      if (answer === 'error') {
        return json(500, { status: 500, code: 'INTERNAL_ERROR', traceId: 'trace-test' });
      }
      return json(200, answer);
    }
    return json(404, { status: 404, code: 'NOT_FOUND' });
  }) as typeof fetch;
}

function makeServer(overrides: Partial<FakeServer> = {}): FakeServer {
  return {
    leaderboard: () => board(),
    neighborhoods: 'ok',
    requests: [],
    neighborhoodCalls: [],
    ...overrides,
  };
}

function NeighborhoodStub(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Text>{`Barrio ${id}`}</Text>;
}

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': () => <Text>Bienvenida</Text>,
  '(auth)/login': () => <Text>Login</Text>,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text>Mapa</Text>,
  leaderboards: LeaderboardsRoute,
  'neighborhood/[id]': NeighborhoodStub,
};

async function openRankings(): Promise<void> {
  await act(async () => {
    await sessionStore.getState().setSession(SESSION);
  });
  renderRouter(routes, { initialUrl: '/leaderboards' });
}

describe('P-23 rankings with the real router (CTZ-45)', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    mockSecureStoreMemory.clear();
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false, staleTime: 30_000 } });
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
    queryClient.clear();
  });

  it('shows the global week with ranks, values and «Tu puesto» outside the top', async () => {
    const server = makeServer();
    installFakeServer(server);
    await openRankings();

    expect(await screen.findByTestId('ranking-row-ana_corre')).toHaveTextContent(/24 zonas/);
    expect(server.requests[0]).toEqual({ metric: 'zones_owned', period: 'week', scope: 'global' });
    expect(screen.getByTestId('ranking-period-range')).toHaveTextContent('14–20 dic');
    expect(screen.getByTestId('ranking-rank-ana_corre-hexagon-filled')).toBeTruthy();
    expect(screen.getByTestId('ranking-rank-luis.km-hexagon-outline')).toBeTruthy();
    expect(screen.queryByTestId('ranking-rank-pedro_r-hexagon-outline')).toBeNull();
    expect(screen.getByTestId('ranking-row-ana_corre').props.accessibilityLabel).toBe(
      'Puesto 1: @ana_corre, 24 zonas',
    );
    expect(screen.getByTestId('ranking-me-bar')).toHaveTextContent(/Tu puesto#147 zonas/);
  });

  it('changes metric and period without leaving the screen', async () => {
    const server = makeServer({
      leaderboard: (query) =>
        query.metric === 'distance_m'
          ? board({
              metric: 'distance_m',
              period: query.period as LeaderboardResponse['period'],
              periodStart: null,
              periodEnd: null,
              items: [{ rank: 1, runner: { id: 'u-ana', handle: 'ana_corre' }, value: 412_800 }],
              me: null,
            })
          : board(),
    });
    installFakeServer(server);
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');

    fireEvent.press(screen.getByTestId('ranking-metric-distance_m'));
    fireEvent.press(screen.getByTestId('ranking-period-all'));

    expect(await screen.findByText('412.8 km')).toBeTruthy();
    expect(server.requests.at(-1)).toEqual({
      metric: 'distance_m',
      period: 'all',
      scope: 'global',
    });
    expect(screen.getByText('Rankings')).toBeTruthy();
    expect(screen.getByTestId('ranking-period-range')).toHaveTextContent('Desde el inicio');
    expect(screen.getByTestId('ranking-me-bar')).toHaveTextContent(
      'Tu puestoAún no apareces. Corre para entrar al ranking.',
    );
  });

  it('switches to a neighborhood: lists them without bbox, falls back to zones and asks with ref', async () => {
    const server = makeServer({
      leaderboard: (query) =>
        query.scope === 'neighborhood'
          ? board({
              scope: 'neighborhood',
              ref: query.ref ?? null,
              items: [
                { rank: 1, runner: { id: 'u-luis', handle: 'luis.km' }, value: 9 },
                { rank: 1, runner: { id: 'u-ana', handle: 'ana_corre' }, value: 9 },
                { rank: 3, runner: { id: ME, handle: 'jorge' }, value: 7 },
              ],
              me: { rank: 3, value: 7 },
            })
          : board(),
    });
    installFakeServer(server);
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');
    fireEvent.press(screen.getByTestId('ranking-metric-xp'));

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));

    expect(await screen.findByTestId('ranking-row-me')).toHaveTextContent(/@jorge \(tú\)/);
    expect(server.neighborhoodCalls).toEqual(['']);
    expect(screen.getByTestId('ranking-neighborhood-value')).toHaveTextContent(BELLA_VISTA.name);
    expect(server.requests.at(-1)).toEqual({
      metric: 'zones_owned',
      period: 'week',
      scope: 'neighborhood',
      ref: BELLA_VISTA.id,
    });
    // Distance and XP are hidden with a neighborhood, not disabled.
    expect(screen.queryByTestId('ranking-metric-xp')).toBeNull();
    expect(screen.queryByTestId('ranking-metric-distance_m')).toBeNull();
    expect(screen.getByTestId('ranking-metric-zones_owned')).toBeTruthy();
    expect(screen.getByTestId('ranking-metric-note')).toHaveTextContent(
      'En un barrio solo se miden zonas.',
    );
    // Tie 1-1-3: both firsts are filled hexagons; the runner is in the list, so no fixed bar.
    expect(screen.getByTestId('ranking-rank-luis.km-hexagon-filled')).toBeTruthy();
    expect(screen.getByTestId('ranking-rank-ana_corre-hexagon-filled')).toBeTruthy();
    expect(screen.queryByTestId('ranking-me-bar')).toBeNull();

    fireEvent.press(screen.getByTestId('ranking-neighborhood-field'));
    fireEvent.press(screen.getByTestId(`ranking-neighborhood-option-${NACO.slug}`));
    fireEvent.press(screen.getByTestId('ranking-metric-zones_conquered'));

    expect(await screen.findByTestId('ranking-neighborhood-value')).toHaveTextContent('Naco');
    await screen.findByTestId('ranking-row-me');
    expect(server.requests.at(-1)).toEqual({
      metric: 'zones_conquered',
      period: 'week',
      scope: 'neighborhood',
      ref: NACO.id,
    });
    expect(server.neighborhoodCalls).toHaveLength(1);
  });

  it('opens P-34 of the chosen neighborhood, and only offers it in a neighborhood ranking', async () => {
    installFakeServer(makeServer());
    await openRankings();
    await screen.findByTestId('ranking-scope');
    expect(screen.queryByTestId('ranking-open-neighborhood')).toBeNull();

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));
    const open = await screen.findByTestId('ranking-open-neighborhood');
    expect(open.props.accessibilityLabel).toBe(`Ver rey o reina de ${NEIGHBORHOODS[0]!.name}`);
    fireEvent.press(open);

    expect(await screen.findByText(`Barrio ${NEIGHBORHOODS[0]!.id}`)).toBeTruthy();
  });

  it('shows the empty state of a neighborhood with no activity', async () => {
    installFakeServer(
      makeServer({
        leaderboard: (query) =>
          query.scope === 'neighborhood'
            ? board({ scope: 'neighborhood', items: [], me: null })
            : board(),
      }),
    );
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));

    expect(await screen.findByTestId('ranking-empty')).toHaveTextContent(
      'Nadie ha sumado todavía en este periodo. Corre una calle de este barrio para estrenarlo.',
    );
    expect(screen.getByTestId('ranking-me-bar')).toHaveTextContent(/Aún no apareces/);
  });

  it('shows the network error and retries', async () => {
    let fail = true;
    installFakeServer(makeServer({ leaderboard: () => (fail ? 'error' : board()) }));
    await openRankings();

    expect(await screen.findByTestId('ranking-error')).toHaveTextContent(
      /No pudimos cargar los rankingsRevisa tu conexión e inténtalo de nuevo\./,
    );
    expect(screen.queryByTestId('ranking-me-bar')).toBeNull();

    fail = false;
    fireEvent.press(screen.getByTestId('ranking-retry-button'));

    expect(await screen.findByTestId('ranking-row-ana_corre')).toBeTruthy();
  });

  it('shows the error when the neighborhoods cannot be listed', async () => {
    installFakeServer(makeServer({ neighborhoods: 'error' }));
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));

    expect(await screen.findByTestId('ranking-error')).toBeTruthy();
    expect(screen.getByTestId('ranking-retry-button')).toBeTruthy();
  });

  it('keeps the selectors usable while the list loads', async () => {
    const server = makeServer({
      leaderboard: (query) => (query.period === 'week' ? 'hang' : board({ period: 'month' })),
    });
    installFakeServer(server);
    await openRankings();

    expect(await screen.findByTestId('ranking-loading')).toBeTruthy();
    expect(screen.getByTestId('ranking-me-skeleton')).toBeTruthy();
    expect(screen.queryByTestId('ranking-me-bar')).toBeNull();

    fireEvent.press(screen.getByTestId('ranking-period-month'));

    expect(await screen.findByTestId('ranking-row-ana_corre')).toBeTruthy();
    expect(server.requests.at(-1)).toMatchObject({ period: 'month' });
  });

  it('gives chips and segments a 44 pt touch area', async () => {
    installFakeServer(makeServer());
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');

    expect(screen.getByTestId('ranking-metric-xp').props.hitSlop).toBe(4);
    expect(screen.getByTestId('ranking-period-week').props.hitSlop).toBe(4);
  });

  it('shows the global empty text when nobody has scored', async () => {
    installFakeServer(makeServer({ leaderboard: () => board({ items: [], me: null }) }));
    await openRankings();

    expect(await screen.findByTestId('ranking-empty')).toHaveTextContent(
      'Nadie ha sumado todavía en este periodo. Corre una calle para estrenarlo.',
    );
  });

  it("keeps the selection neutral: cyan only on the runner's own place", async () => {
    installFakeServer(makeServer());
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');

    const cyans = Object.values(colorPalettes).map((palette) => palette.brand.primary);
    const textPrimaries = Object.values(colorPalettes).map((palette) => palette.text.primary);
    for (const id of [
      'ranking-metric-zones_owned',
      'ranking-scope-global',
      'ranking-period-week',
    ]) {
      const { backgroundColor } = flattenStyle(screen.getByTestId(id).props.style);
      expect(textPrimaries).toContain(backgroundColor);
      expect(cyans).not.toContain(backgroundColor);
    }
    const { borderColor } = flattenStyle(screen.getByTestId('ranking-me-bar').props.style);
    expect(cyans).toContain(borderColor);
  });

  it('fades the chip row at the edge where chips are cut', async () => {
    installFakeServer(makeServer());
    await openRankings();
    await screen.findByTestId('ranking-row-ana_corre');
    const chips = screen.getByTestId('ranking-metric-chips');
    expect(screen.queryByTestId('ranking-fade-right')).toBeNull();

    act(() => {
      fireEvent(chips, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 328, height: 44 } },
      });
      fireEvent(chips, 'contentSizeChange', 470, 44);
    });
    expect(screen.getByTestId('ranking-fade-right')).toBeTruthy();
    expect(screen.queryByTestId('ranking-fade-left')).toBeNull();

    act(() => {
      fireEvent.scroll(chips, { nativeEvent: { contentOffset: { x: 142, y: 0 } } });
    });
    expect(screen.getByTestId('ranking-fade-left')).toBeTruthy();
    expect(screen.queryByTestId('ranking-fade-right')).toBeNull();
  });
});

function flattenStyle(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map(flattenStyle));
  }
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
