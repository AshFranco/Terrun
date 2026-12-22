import { act, fireEvent } from '@testing-library/react-native';
import { Slot } from 'expo-router';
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

// Mock of GET /settings/public: values other than 5 and 30 prove the help texts read them.
const PUBLIC_SETTINGS = {
  territory: { zoneResolution: 9, conquestThreshold: 4, ownershipWindowDays: 21 },
};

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
    if (url.pathname === '/api/v1/settings/public') {
      return json(200, PUBLIC_SETTINGS);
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

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': () => <Text>Bienvenida</Text>,
  '(auth)/login': () => <Text>Login</Text>,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text>Mapa</Text>,
  leaderboards: LeaderboardsRoute,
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

  it('shows «Tu puesto», the podium 2-1-3 and the list from the 4th place', async () => {
    const server = makeServer();
    installFakeServer(server);
    await openRankings();

    expect(await screen.findByTestId('ranking-podium-ana_corre')).toHaveTextContent(/24 zonas/);
    expect(server.requests[0]).toEqual({ metric: 'zones_owned', period: 'week', scope: 'global' });
    // «Tu puesto» card on top: cyan border only because `me` exists.
    const card = screen.getByTestId('ranking-me-card');
    expect(screen.getByTestId('ranking-period-range')).toHaveTextContent('14–20 dic');
    expect(screen.getByTestId('ranking-me-rank')).toHaveTextContent('#14');
    expect(screen.getByTestId('ranking-me-value')).toHaveTextContent('7 zonas');
    expect(screen.getByTestId('ranking-me-help')).toHaveTextContent(
      'Zonas que dominas: tienes más celdas que nadie en los últimos 21 días.',
    );
    expect(card.props.accessibilityLabel).toBe(
      'Tu puesto en Zonas dominadas, 14–20 dic: puesto 14, 7 zonas. Zonas que dominas: tienes más celdas que nadie en los últimos 21 días.',
    );
    expect(screen.getByTestId('ranking-me-texture')).toBeTruthy();
    // Podium: 1st filled and larger, 2nd and 3rd outlined, laid out 2-1-3.
    expect(screen.getByTestId('ranking-podium-ana_corre-first-filled')).toBeTruthy();
    expect(screen.getByTestId('ranking-podium-luis.km-second-outline')).toBeTruthy();
    expect(screen.getByTestId('ranking-podium-marta-third-outline')).toBeTruthy();
    const places = screen
      .getByTestId('ranking-podium')
      .findAll((node: RenderedNode) =>
        /^ranking-podium-[^-]+$/.test(String(node.props.testID ?? '')),
      )
      .map((node: RenderedNode) => node.props.testID as string);
    expect([...new Set(places)]).toEqual([
      'ranking-podium-luis.km',
      'ranking-podium-ana_corre',
      'ranking-podium-marta',
    ]);
    expect(screen.getByTestId('ranking-podium-ana_corre').props.accessibilityLabel).toBe(
      'Puesto 1: @ana_corre, 24 zonas',
    );
    expect(screen.getByTestId('ranking-podium').props['aria-label']).toBe('Podio');
    // The list starts at the 4th place; podium runners are not repeated.
    expect(screen.getByTestId('ranking-row-pedro_r')).toHaveTextContent(/17 zonas/);
    expect(screen.queryByTestId('ranking-row-ana_corre')).toBeNull();
    expect(screen.queryByTestId('ranking-me-bar')).toBeNull();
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
    await screen.findByTestId('ranking-podium-ana_corre');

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
    expect(screen.getByTestId('ranking-me-none')).toHaveTextContent(
      'Aún no apareces. Corre para entrar al ranking.',
    );
    expect(screen.getByTestId('ranking-me-help')).toHaveTextContent(
      'Kilómetros que sumaste en este periodo.',
    );
    // A single runner: only the 1st place on the podium and no list rows.
    expect(screen.getByTestId('ranking-podium-ana_corre-first-filled')).toBeTruthy();
    expect(screen.queryByTestId(/^ranking-row-/)).toBeNull();
  });

  it('switches to a neighborhood: lists them without bbox, falls back to zones and asks with ref', async () => {
    const server = makeServer({
      leaderboard: (query) =>
        query.scope === 'neighborhood'
          ? board({
              metric: query.metric as LeaderboardResponse['metric'],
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
    await screen.findByTestId('ranking-podium-ana_corre');
    fireEvent.press(screen.getByTestId('ranking-metric-xp'));

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));

    expect(await screen.findByTestId('ranking-podium-jorge-ring')).toBeTruthy();
    expect(server.neighborhoodCalls).toEqual(['']);
    expect(screen.getByTestId('ranking-neighborhood-value')).toHaveTextContent(BELLA_VISTA.name);
    expect(server.requests.at(-1)).toEqual({
      metric: 'zones_owned',
      period: 'week',
      scope: 'neighborhood',
      ref: BELLA_VISTA.id,
    });
    // Only the two zone tabs in a neighborhood: distance and XP are hidden, not disabled.
    expect(screen.queryByTestId('ranking-metric-xp')).toBeNull();
    expect(screen.queryByTestId('ranking-metric-distance_m')).toBeNull();
    expect(screen.getByTestId('ranking-metric-zones_owned')).toBeTruthy();
    expect(screen.getByTestId('ranking-metric-zones_conquered')).toBeTruthy();
    // Tie 1-1-3: both firsts share the large filled hexagon and keep the server order.
    expect(screen.getByTestId('ranking-podium-luis.km-first-filled')).toBeTruthy();
    expect(screen.getByTestId('ranking-podium-ana_corre-first-filled')).toBeTruthy();
    expect(screen.getByTestId('ranking-podium-jorge-third-outline')).toBeTruthy();
    expect(screen.getByTestId('ranking-podium-jorge').props.accessibilityLabel).toBe(
      'Puesto 3: tú, 7 zonas',
    );
    expect(screen.queryByTestId('ranking-row-me')).toBeNull();

    fireEvent.press(screen.getByTestId('ranking-neighborhood-field'));
    fireEvent.press(screen.getByTestId(`ranking-neighborhood-option-${NACO.slug}`));
    fireEvent.press(screen.getByTestId('ranking-metric-zones_conquered'));

    expect(await screen.findByTestId('ranking-neighborhood-value')).toHaveTextContent('Naco');
    expect(
      await screen.findByText(
        'Zonas que conquistaste: recorriste 4 de sus 7 celdas. La conquista no vence.',
      ),
    ).toBeTruthy();
    expect(server.requests.at(-1)).toEqual({
      metric: 'zones_conquered',
      period: 'week',
      scope: 'neighborhood',
      ref: NACO.id,
    });
    expect(server.neighborhoodCalls).toHaveLength(1);
  });

  it('raises the runner row in the list when it is outside the podium', async () => {
    installFakeServer(
      makeServer({
        leaderboard: () =>
          board({
            items: [...board().items, { rank: 5, runner: { id: ME, handle: 'jorge' }, value: 15 }],
            me: { rank: 5, value: 15 },
          }),
      }),
    );
    await openRankings();

    const row = await screen.findByTestId('ranking-row-me');
    expect(row).toHaveTextContent(/@jorge \(tú\)/);
    const elevated = Object.values(colorPalettes).map((palette) => palette.background.elevated);
    expect(elevated).toContain(flattenStyle(row.props.style).backgroundColor);
    expect(
      flattenStyle(screen.getByTestId('ranking-row-pedro_r').props.style).backgroundColor,
    ).toBeUndefined();
    expect(screen.queryByTestId(/-ring$/)).toBeNull();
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
    await screen.findByTestId('ranking-podium-ana_corre');

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));

    expect(await screen.findByTestId('ranking-empty')).toHaveTextContent(
      'Nadie ha sumado todavía en este periodo. Corre una calle de este barrio para estrenarlo.',
    );
    expect(screen.getByTestId('ranking-me-none')).toHaveTextContent(/Aún no apareces/);
    expect(screen.queryByTestId('ranking-podium')).toBeNull();
  });

  it('shows the network error and retries', async () => {
    let fail = true;
    installFakeServer(makeServer({ leaderboard: () => (fail ? 'error' : board()) }));
    await openRankings();

    expect(await screen.findByTestId('ranking-error')).toHaveTextContent(
      /No pudimos cargar los rankingsRevisa tu conexión e inténtalo de nuevo\./,
    );
    expect(screen.queryByTestId('ranking-me-card')).toBeNull();
    expect(screen.getByTestId('ranking-retry-button')).toHaveTextContent('Reintentar');

    fail = false;
    fireEvent.press(screen.getByTestId('ranking-retry-button'));

    expect(await screen.findByTestId('ranking-podium-ana_corre')).toBeTruthy();
    expect(screen.queryByTestId('ranking-retry-button')).toBeNull();
  });

  it('shows the error when the neighborhoods cannot be listed', async () => {
    installFakeServer(makeServer({ neighborhoods: 'error' }));
    await openRankings();
    await screen.findByTestId('ranking-podium-ana_corre');

    fireEvent.press(screen.getByTestId('ranking-scope-neighborhood'));

    expect(await screen.findByTestId('ranking-error')).toBeTruthy();
    expect(screen.getByTestId('ranking-retry-button')).toBeTruthy();
  });

  it('keeps the selectors usable while the podium and the list load', async () => {
    const server = makeServer({
      leaderboard: (query) => (query.period === 'week' ? 'hang' : board({ period: 'month' })),
    });
    installFakeServer(server);
    await openRankings();

    expect(await screen.findByTestId('ranking-loading')).toBeTruthy();
    expect(screen.getByTestId('ranking-podium-skeleton')).toBeTruthy();
    expect(screen.getByTestId('ranking-me-skeleton')).toBeTruthy();
    expect(screen.queryByTestId('ranking-me-card')).toBeNull();

    fireEvent.press(screen.getByTestId('ranking-period-month'));

    expect(await screen.findByTestId('ranking-podium-ana_corre')).toBeTruthy();
    expect(server.requests.at(-1)).toMatchObject({ period: 'month' });
  });

  it('gives tabs and segments a 44 pt touch area', async () => {
    installFakeServer(makeServer());
    await openRankings();
    await screen.findByTestId('ranking-podium-ana_corre');

    for (const id of ['ranking-period-week', 'ranking-scope-global']) {
      const segment = screen.getByTestId(id);
      const { minHeight } = flattenStyle(segment.props.style);
      expect(Number(minHeight) + 2 * Number(segment.props.hitSlop)).toBeGreaterThanOrEqual(44);
    }
    for (const metric of ['zones_owned', 'zones_conquered', 'distance_m', 'xp']) {
      const tab = flattenStyle(screen.getByTestId(`ranking-metric-${metric}`).props.style);
      expect(tab.minHeight).toBeGreaterThanOrEqual(44);
      expect(tab.minWidth).toBeGreaterThanOrEqual(44);
    }
  });

  it('shows the global empty text when nobody has scored', async () => {
    installFakeServer(makeServer({ leaderboard: () => board({ items: [], me: null }) }));
    await openRankings();

    expect(await screen.findByTestId('ranking-empty')).toHaveTextContent(
      'Nadie ha sumado todavía en este periodo. Corre una calle para estrenarlo.',
    );
  });

  it('keeps the selection neutral: one cyan, only on the card border when the runner ranks', async () => {
    installFakeServer(
      makeServer({ leaderboard: (query) => board(query.period === 'all' ? { me: null } : {}) }),
    );
    await openRankings();
    await screen.findByTestId('ranking-podium-ana_corre');

    const cyans = Object.values(colorPalettes).map((palette) => palette.brand.primary);
    const surfaces = Object.values(colorPalettes).map((palette) => palette.background.surface);
    const textPrimaries = Object.values(colorPalettes).map((palette) => palette.text.primary);
    for (const id of ['ranking-scope-global', 'ranking-period-week']) {
      const style = flattenStyle(screen.getByTestId(id).props.style);
      expect(surfaces).toContain(style.backgroundColor);
      expect(textPrimaries).toContain(style.borderColor);
      expect(style.borderWidth).toBe(1.2);
    }
    const indicator = flattenStyle(screen.getByTestId('ranking-metric-indicator').props.style);
    expect(textPrimaries).toContain(indicator.backgroundColor);
    expect(cyans).toContain(
      flattenStyle(screen.getByTestId('ranking-me-card').props.style).borderColor,
    );
    const cyanNodes = screen.root.findAll((node: RenderedNode) =>
      Object.values(flattenStyle(node.props.style)).some(
        (value) => typeof value === 'string' && cyans.includes(value),
      ),
    );
    expect(new Set(cyanNodes.map((node: RenderedNode) => node.props.testID))).toEqual(
      new Set(['ranking-me-card']),
    );

    fireEvent.press(screen.getByTestId('ranking-period-all'));
    await screen.findByTestId('ranking-me-none');
    expect(cyans).not.toContain(
      flattenStyle(screen.getByTestId('ranking-me-card').props.style).borderColor,
    );
  });
});

/** The part of a rendered host node these tests read. */
type RenderedNode = { props: Record<string, unknown> };

function flattenStyle(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map(flattenStyle));
  }
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
