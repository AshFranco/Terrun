import { act, fireEvent } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { queryClient, type PublicSettings, type ZoneDetail } from '@/api';
import { sessionStore, type AuthResponse } from '@/state';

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
  return { zone: makeZone(), zoneStatus: 200, settingsStatus: 200, paths: [], ...overrides };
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

  it('shows the drawing, progress, state and top of a zone in progress', async () => {
    installFakeServer(makeServer());
    await openZone();

    expect(await screen.findByTestId('zone-progress')).toHaveTextContent('3 de 7 sub-celdas');
    expect(screen.getByTestId('zone-progress-hint')).toHaveTextContent(
      'Te faltan 2 para conquistarla.',
    );
    expect(screen.getByTestId('zone-status-label')).toHaveTextContent('En progreso');
    expect(screen.getByTestId('zone-state-message')).toHaveTextContent(
      'Nadie domina esta zona todavía.',
    );
    expect(screen.getByText('12 corredores la han conquistado.')).toBeTruthy();
    expect(await screen.findByText('Más activos en los últimos 30 días')).toBeTruthy();
    expect(screen.getByTestId('zone-drawing').props.accessibilityLabel).toBe(
      '3 de 7 sub-celdas visitadas. Estado: En progreso.',
    );
    for (const position of [0, 1, 2]) {
      expect(screen.getByTestId(`sub-cell-mark-${position}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('sub-cell-mark-3')).toBeNull();
  });

  it('marks the current runner in the top with "(tú)", not only by color', async () => {
    installFakeServer(makeServer());
    await openZone();

    expect(await screen.findByTestId('zone-top-row-3')).toHaveTextContent(/@jorge \(tú\)/);
    expect(screen.getByTestId('zone-top-row-1')).toHaveTextContent(/@ana_corre/);
    expect(screen.getByTestId('zone-top-row-1')).not.toHaveTextContent(/\(tú\)/);
  });

  it('tells the owner when their points expire', async () => {
    installFakeServer(
      makeServer({
        zone: makeZone({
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
    expect(screen.getByTestId('zone-progress-hint')).toHaveTextContent(
      'La conquistaste el 20 nov 2026.',
    );
    expect(screen.getByTestId('zone-state-message')).toHaveTextContent(
      'Tienes 42 puntos. Tus puntos más antiguos vencen el 19 dic 2026.',
    );
  });

  it('shows an empty top with an invitation instead of an empty card', async () => {
    installFakeServer(
      makeServer({ zone: makeZone({ top: [], status: 'free', totalConquerors: 0 }) }),
    );
    await openZone();

    expect(
      await screen.findByText('Nadie ha corrido aquí en los últimos 30 días. Sé el primero.'),
    ).toBeTruthy();
    expect(screen.queryByText(/la han conquistado/)).toBeNull();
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

  it('offers to retry after a server or network error, and recovers', async () => {
    const server = makeServer({ zoneStatus: 500 });
    installFakeServer(server);
    await openZone();

    expect(await screen.findByTestId('zone-load-error')).toBeTruthy();
    server.zoneStatus = 200;
    fireEvent.press(screen.getByTestId('zone-retry-button'));

    expect(await screen.findByTestId('zone-progress')).toHaveTextContent('3 de 7 sub-celdas');
  });

  it('still works when the public settings fail, with a title without a number', async () => {
    installFakeServer(makeServer({ settingsStatus: 500 }));
    await openZone();

    expect(await screen.findByTestId('zone-progress')).toBeTruthy();
    expect(await screen.findByText('Más activos')).toBeTruthy();
  });
});
