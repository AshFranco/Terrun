import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { queryClient, type PublicSettings, type ZoneDetail, type ZoneEvent } from '@/api';
import { sessionStore, type AuthResponse } from '@/state';
import { colorPalettes } from '@/theme';

import AuthLayout from '../../../app/(auth)/_layout';
import RootLayout from '../../../app/_layout';
import ZoneDetailRoute from '../../../app/zone/[h3]';
import ZoneStackLayout from '../../../app/zone/_layout';
import { zoneFixture } from './zoneFixture';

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

const ZONE_H3 = '894c6b2d1a7ffff';
const ME = '01937c6a-4444-7000-8000-000000000005';

const SESSION: AuthResponse = {
  accessToken: 'access-zone',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'refresh-zone',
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

const SETTINGS: PublicSettings = {
  territory: { zoneResolution: 9, conquestThreshold: 5, ownershipWindowDays: 30 },
  activity: { maxPoints: 30_000, maxDurationH: 12, autoPauseSpeedMps: 0.5 },
  xp: { levelCurve: { base: 100, exponent: 1.5 } },
  privacy: { routeTrimM: 200 },
} as PublicSettings;

function makeZone(overrides: Partial<ZoneDetail> = {}): ZoneDetail {
  const fixture = zoneFixture(0b0000111);
  return {
    h3: ZONE_H3,
    ...fixture,
    status: 'in_progress',
    myProgress: { cellMask: 0b0000111, visitedCells: 3, conquestThreshold: 5 },
    conqueredAt: null,
    totalConquerors: 12,
    owner: null,
    pointsExpireOn: null,
    neighborhood: null,
    top: [
      { id: 'u-ana', handle: 'ana_corre', points: 42 },
      { id: 'u-luis', handle: 'luis.km', points: 37 },
      { id: ME, handle: 'jorge', points: 20 },
    ],
    ...overrides,
  };
}

type FakeServer = {
  zone: ZoneDetail;
  zoneStatus: number;
  settingsStatus: number;
  events: ZoneEvent[];
  eventsStatus: number;
  paths: string[];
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
    server.paths.push(url.pathname);
    if (url.pathname === '/api/v1/settings/public') {
      return server.settingsStatus === 200
        ? json(200, SETTINGS)
        : json(server.settingsStatus, { status: server.settingsStatus, code: 'INTERNAL_ERROR' });
    }
    if (url.pathname === `/api/v1/zones/${ZONE_H3}/events`) {
      return server.eventsStatus === 200
        ? json(200, server.events)
        : json(server.eventsStatus, { status: server.eventsStatus, code: 'INTERNAL_ERROR' });
    }
    if (url.pathname === `/api/v1/zones/${ZONE_H3}`) {
      return server.zoneStatus === 200
        ? json(200, server.zone)
        : json(server.zoneStatus, {
            status: server.zoneStatus,
            code: server.zoneStatus === 400 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR',
            traceId: 'trace-test',
          });
    }
    return json(404, { status: 404, code: 'NOT_FOUND' });
  }) as typeof fetch;
}

function makeServer(overrides: Partial<FakeServer> = {}): FakeServer {
  return {
    zone: makeZone(),
    zoneStatus: 200,
    settingsStatus: 200,
    events: [],
    eventsStatus: 200,
    paths: [],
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
  'zone/_layout': ZoneStackLayout,
  'zone/[h3]': ZoneDetailRoute,
};

async function openZone(h3: string = ZONE_H3): Promise<void> {
  await act(async () => {
    await sessionStore.getState().setSession(SESSION);
  });
  renderRouter(routes, { initialUrl: `/zone/${h3}` });
}

describe('P-13 zone detail with the real router (CTZ-44)', () => {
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

  it('shows the title, the progress card, message and top of a zone in progress', async () => {
    installFakeServer(makeServer());
    await openZone();

    // v2 card: "Llevas", the count large and the rest of the approved `zone.progress` text.
    const progress = await screen.findByTestId('zone-progress');
    expect(progress.props.accessibilityLabel).toBe('Llevas · 3 de 7 celdas');
    expect(screen.getByTestId('zone-progress-owner')).toHaveTextContent('Llevas');
    expect(screen.getByTestId('zone-progress-count')).toHaveTextContent('3 de 7 celdas');
    expect(screen.getByTestId('zone-hero')).toBeTruthy();
    expect(screen.getByTestId('zone-status-label')).toHaveTextContent('En progreso');
    expect(screen.getByTestId('zone-status-icon-in_progress')).toBeTruthy();
    expect(screen.getByTestId('zone-message')).toHaveTextContent(
      'Te faltan 2 celdas para conquistarla. Nadie domina esta zona todavía.',
    );
    expect(screen.getByTestId('zone-conquerors')).toHaveTextContent(
      '12 personas la han conquistado.',
    );
    expect(screen.queryByTestId('zone-conquered-badge')).toBeNull();
    expect(await screen.findByText('Quienes más corren aquí · últimos 30 días')).toBeTruthy();
    expect(screen.getByTestId('zone-progress-cells').props.accessibilityLabel).toBe(
      '3 de 7 celdas visitadas. Estado: En progreso.',
    );
    // Phase 1: no "Correr aquí" until CTZ-33.
    expect(screen.queryByText('Correr aquí')).toBeNull();
  });

  it('a free zone shows only the count, the API threshold and no conquerors line', async () => {
    installFakeServer(
      makeServer({
        zone: makeZone({
          ...zoneFixture(0),
          status: 'free',
          myProgress: { cellMask: 0, visitedCells: 0, conquestThreshold: 6 },
          totalConquerors: 0,
        }),
      }),
    );
    await openZone();

    const progress = await screen.findByTestId('zone-progress');
    expect(progress.props.accessibilityLabel).toBe('0 de 7 celdas');
    expect(screen.getByTestId('zone-progress-count')).toHaveTextContent(/^0 de 7 celdas$/);
    expect(screen.queryByTestId('zone-progress-owner')).toBeNull();
    expect(screen.getByTestId('zone-status-label')).toHaveTextContent('Zona libre');
    expect(screen.getByTestId('zone-status-icon-free')).toBeTruthy();
    expect(screen.getByTestId('zone-message')).toHaveTextContent(
      'Recorre 6 de sus 7 celdas para conquistarla. Nadie domina esta zona todavía.',
    );
    expect(screen.queryByTestId('zone-conquerors')).toBeNull();
  });

  it('says the conquest is being processed when the cells are there but the server has none yet', async () => {
    installFakeServer(
      makeServer({
        zone: makeZone({
          ...zoneFixture(0b0011111),
          myProgress: { cellMask: 0b0011111, visitedCells: 5, conquestThreshold: 5 },
        }),
      }),
    );
    await openZone();

    expect(await screen.findByTestId('zone-message')).toHaveTextContent(
      'Ya tienes las celdas. Tu conquista aparece al terminar de procesar la carrera.',
    );
    expect(screen.getByTestId('zone-status-label')).toHaveTextContent('En progreso');
    expect(screen.getByTestId('zone-status-icon-pending')).toBeTruthy();
    expect(screen.queryByTestId('zone-conquered-badge')).toBeNull();
  });

  it('a conquered zone says when, without the badge (the title already says it)', async () => {
    installFakeServer(
      makeServer({
        zone: makeZone({
          ...zoneFixture(0b0111111),
          status: 'conquered',
          myProgress: { cellMask: 0b0111111, visitedCells: 6, conquestThreshold: 5 },
          conqueredAt: '2026-11-28T15:00:00Z',
        }),
      }),
    );
    await openZone();

    expect(await screen.findByTestId('zone-status-label')).toHaveTextContent('Conquistada');
    expect(screen.getByTestId('zone-status-icon-conquered')).toBeTruthy();
    expect(screen.getByTestId('zone-message')).toHaveTextContent(
      'La conquistaste el 28 nov 2026. Nadie la domina. Recórrela otra vez para dominarla.',
    );
    expect(screen.queryByTestId('zone-conquered-badge')).toBeNull();
  });

  it('tells the owner when their points expire, with the "Conquistada" badge', async () => {
    installFakeServer(
      makeServer({
        zone: makeZone({
          ...zoneFixture(0b0111111),
          status: 'owned_by_me',
          myProgress: { cellMask: 0b0111111, visitedCells: 6, conquestThreshold: 5 },
          conqueredAt: '2026-11-20T15:00:00Z',
          owner: { id: ME, handle: 'jorge', points: 42 },
          pointsExpireOn: '2026-12-19',
        }),
      }),
    );
    await openZone();

    expect(await screen.findByTestId('zone-status-label')).toHaveTextContent('La dominas');
    expect(screen.getByTestId('zone-status-icon-owned_by_me')).toBeTruthy();
    expect(screen.getByTestId('zone-conquered-badge')).toHaveTextContent(/Conquistada/);
    expect(screen.getByTestId('zone-message')).toHaveTextContent(
      'La dominas con 42 puntos. Tus puntos más antiguos vencen el 19 dic 2026.',
    );
  });

  it('names the other owner and the cells the runner still needs', async () => {
    installFakeServer(
      makeServer({
        zone: makeZone({
          ...zoneFixture(0b0001111),
          status: 'owned_by_other',
          myProgress: { cellMask: 0b0001111, visitedCells: 4, conquestThreshold: 5 },
          owner: { id: 'u-ana', handle: 'ana_corre', points: 42 },
          totalConquerors: 1,
        }),
      }),
    );
    await openZone();

    expect(await screen.findByTestId('zone-status-label')).toHaveTextContent(
      'La domina @ana_corre',
    );
    expect(screen.getByTestId('zone-status-icon-owned_by_other')).toBeTruthy();
    expect(screen.getByTestId('zone-message')).toHaveTextContent(
      '@ana_corre la domina con 42 puntos. Suma más para dominarla tú. Te falta 1 celda para conquistarla.',
    );
    expect(screen.getByTestId('zone-conquerors')).toHaveTextContent('1 persona la ha conquistado.');
    expect(screen.queryByTestId('zone-conquered-badge')).toBeNull();
  });

  it('keeps «Volver» neutral: the only cyan of P-13 is the main button', async () => {
    installFakeServer(makeServer());
    await openZone();
    await screen.findByTestId('zone-status-label');

    const style = [screen.getByText('Volver').props.style].flat(Infinity);
    const color = Object.assign({}, ...style).color;
    const textPrimaries = Object.values(colorPalettes).map((palette) => palette.text.primary);
    const cyans = Object.values(colorPalettes).map((palette) => palette.brand.primary);
    expect(textPrimaries).toContain(color);
    expect(cyans).not.toContain(color);
  });

  it('marks the current runner in the top with "(tú)", not only by color', async () => {
    installFakeServer(makeServer());
    await openZone();

    expect(await screen.findByTestId('zone-top-row-3')).toHaveTextContent(/@jorge \(tú\)/);
    expect(screen.getByTestId('zone-top-row-1')).toHaveTextContent(/@ana_corre/);
    expect(screen.getByTestId('zone-top-row-1')).not.toHaveTextContent(/\(tú\)/);
  });

  it('shows an empty top with an invitation instead of an empty list', async () => {
    installFakeServer(
      makeServer({ zone: makeZone({ top: [], status: 'free', totalConquerors: 0 }) }),
    );
    await openZone();

    expect(await screen.findByTestId('zone-top-empty')).toHaveTextContent(
      'Nadie ha corrido aquí en 30 días. Corre una calle de esta zona.',
    );
  });

  it('shows a dotted outline and "Cargando la zona…" while loading', async () => {
    installFakeServer(makeServer());
    await openZone();

    expect(await screen.findByTestId('zone-loading')).toHaveTextContent('Cargando la zona…');
    expect(await screen.findByTestId('zone-progress')).toBeTruthy();
  });

  it('does not call the API for a malformed zone in the link', async () => {
    const server = makeServer();
    installFakeServer(server);
    await openZone('..%2Fme');

    expect(await screen.findByTestId('zone-not-found')).toBeTruthy();
    expect(server.paths.some((path) => path.startsWith('/api/v1/zones'))).toBe(false);
  });

  it('shows "Esta zona no existe" when the API rejects the index (400)', async () => {
    installFakeServer(makeServer({ zoneStatus: 400 }));
    await openZone();

    expect(await screen.findByTestId('zone-not-found')).toHaveTextContent(/Esta zona no existe\./);
  });

  it('after a server or network error shows the two error lines without cells, and recovers', async () => {
    const server = makeServer({ zoneStatus: 500 });
    installFakeServer(server);
    await openZone();

    const error = await screen.findByTestId('zone-load-error');
    expect(error).toHaveTextContent(/No pudimos cargar la zona/);
    expect(error).toHaveTextContent(/Revisa tu conexión e inténtalo de nuevo\./);
    expect(screen.queryByTestId('zone-progress-cells')).toBeNull();
    server.zoneStatus = 200;
    fireEvent.press(screen.getByTestId('zone-retry-button'));

    expect((await screen.findByTestId('zone-progress')).props.accessibilityLabel).toBe(
      'Llevas · 3 de 7 celdas',
    );
  });

  it('still works when the public settings fail, with a title without a number', async () => {
    installFakeServer(makeServer({ settingsStatus: 500 }));
    await openZone();

    expect(await screen.findByTestId('zone-progress')).toBeTruthy();
    expect(await screen.findByText('Quienes más corren aquí')).toBeTruthy();
  });

  it('shows the new owner and the theft of a stolen zone (RF-22, CTZ-54)', async () => {
    const ana = { id: 'u-ana', handle: 'ana_corre' };
    const me = { id: ME, handle: 'jorge' };
    installFakeServer(
      makeServer({
        zone: makeZone({
          status: 'owned_by_other',
          owner: { id: 'u-ana', handle: 'ana_corre', points: 42 },
        }),
        events: [
          {
            type: 'stolen',
            user: ana,
            previousOwner: me,
            points: 42,
            occurredAt: '2026-12-28T15:00:00Z',
          },
          {
            type: 'defended',
            user: me,
            previousOwner: null,
            points: 31,
            occurredAt: '2026-12-21T15:00:00Z',
          },
          {
            type: 'defended',
            user: me,
            previousOwner: null,
            points: 25,
            occurredAt: '2026-12-20T15:00:00Z',
          },
          {
            type: 'ownership_gained',
            user: me,
            previousOwner: null,
            points: 18,
            occurredAt: '2026-12-14T15:00:00Z',
          },
        ],
      }),
    );
    await openZone();

    expect(await screen.findByTestId('zone-status-label')).toHaveTextContent(
      'La domina @ana_corre',
    );
    const theft = await screen.findByTestId('zone-history-row-1');
    expect(theft).toHaveTextContent(/@ana_corre te robó la zona\.28 dic 202642 pts$/);
    expect(theft.props.accessibilityLabel).toBe('@ana_corre te robó la zona. 42 pts 28 dic 2026');
    expect(screen.getByTestId('zone-history-row-2')).toHaveTextContent(/Defendiste la zona/);
    expect(screen.getByTestId('zone-history-row-3')).toHaveTextContent(/Tomaste el dominio/);
    expect(screen.queryByTestId('zone-history-row-4')).toBeNull();
  });

  it('hides the history of a zone without changes', async () => {
    const server = makeServer();
    installFakeServer(server);
    await openZone();

    await screen.findByTestId('zone-top');
    await waitFor(() => expect(server.paths).toContain(`/api/v1/zones/${ZONE_H3}/events`));
    await waitFor(() => expect(screen.queryByTestId('zone-history')).toBeNull());
  });

  it('keeps the zone on screen when only the history fails, and retries it', async () => {
    const server = makeServer({ eventsStatus: 500 });
    installFakeServer(server);
    await openZone();

    expect(await screen.findByText('No pudimos cargar el historial.')).toBeTruthy();
    expect(screen.getByTestId('zone-progress')).toBeTruthy();

    server.eventsStatus = 200;
    server.events = [
      {
        type: 'ownership_gained',
        user: { id: 'u-ana', handle: 'ana_corre' },
        previousOwner: null,
        points: 5,
        occurredAt: '2026-12-14T15:00:00Z',
      },
    ];
    fireEvent.press(screen.getByTestId('zone-history-retry'));
    expect(await screen.findByText('@ana_corre tomó el dominio.')).toBeTruthy();
    expect(screen.queryByTestId('zone-history-error')).toBeNull();
  });
});
