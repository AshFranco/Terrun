import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import {
  ApiError,
  apiClient,
  queryClient,
  type MyNeighborhoodItem,
  type NeighborhoodDetail,
} from '@/api';
import { buildNeighborhoodSvgPath, computeNeighborhoodBounds } from '@/neighborhoods';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import RootLayout from '../../app/_layout';
import NeighborhoodStackLayout from '../../app/neighborhood/_layout';
import NeighborhoodDetailRoute from '../../app/neighborhood/[id]';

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

const PIANTINI_ID = '2c1e6e11-41b3-544d-96c5-9c7484e57792';
const NACO_ID = '7a9d3f44-62c1-5218-81a9-3f4a6b8c9d10';
const ME_ID = '01937c6a-4444-7000-8000-000000000009';
const OTHER_ID = '01937c6a-4444-7000-8000-000000000010';

const SESSION: AuthResponse = {
  accessToken: 'access-p34',
  accessTokenExpiresAt: '2030-01-01T00:15:00Z',
  refreshToken: 'refresh-p34',
  refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
  user: {
    id: ME_ID,
    email: 'rowlis@terrun.test',
    displayName: 'Rowlis',
    handle: 'rowlis.run',
    isEmailVerified: true,
    role: 'runner',
  },
};

function makeNeighborhood(overrides: Partial<NeighborhoodDetail> = {}): NeighborhoodDetail {
  return {
    id: PIANTINI_ID,
    name: 'Piantini',
    slug: 'piantini',
    city: 'Santo Domingo',
    country: 'DO',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [-69.941, 18.468],
            [-69.929, 18.468],
            [-69.929, 18.479],
            [-69.941, 18.479],
            [-69.941, 18.468],
          ],
        ],
      ],
    },
    center: [-69.935, 18.4735],
    ruler: {
      id: OTHER_ID,
      handle: 'ana_corre',
      zonesOwned: 5,
      since: '2026-12-18T15:00:00Z',
    },
    minZonesForRuler: 3,
    top: [
      { rank: 1, id: OTHER_ID, handle: 'ana_corre', zonesOwned: 5 },
      { rank: 2, id: ME_ID, handle: 'rowlis.run', zonesOwned: 3 },
    ],
    myZonesOwned: 3,
    myRank: 2,
    ...overrides,
  };
}

const routes = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/welcome': () => <Text>Bienvenida</Text>,
  '(auth)/login': () => <Text>Login</Text>,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/map': () => <Text testID="map-screen">Mapa</Text>,
  'neighborhood/_layout': NeighborhoodStackLayout,
  'neighborhood/[id]': NeighborhoodDetailRoute,
};

describe('P-34 neighborhood detail screen (CTZ-95)', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false, gcTime: 0 } });
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('projects MultiPolygon geometry into a closed SVG path and ignores empty coordinates', () => {
    expect(buildNeighborhoodSvgPath(null)).toBeNull();
    expect(buildNeighborhoodSvgPath({ type: 'MultiPolygon', coordinates: [] })).toBeNull();

    const path = buildNeighborhoodSvgPath(makeNeighborhood().geometry);
    expect(path).toMatch(/^M[\d.,]+ L[\d.,]+ .* Z$/);
    expect(computeNeighborhoodBounds(makeNeighborhood().geometry)).toEqual([
      -69.941, 18.468, -69.929, 18.479,
    ]);
  });

  it('shows active crown, boundary silhouette, personal position and standings with non-color markers', async () => {
    const mineList: MyNeighborhoodItem[] = [
      {
        id: PIANTINI_ID,
        name: 'Piantini',
        slug: 'piantini',
        myZonesOwned: 3,
        myRank: 2,
        isRuler: false,
        ruler: makeNeighborhood().ruler,
      },
      {
        id: NACO_ID,
        name: 'Naco',
        slug: 'naco',
        myZonesOwned: 4,
        myRank: 1,
        isRuler: true,
        ruler: { id: ME_ID, handle: 'rowlis.run', zonesOwned: 4, since: '2026-12-18T12:00:00Z' },
      },
    ];

    jest.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === `/api/v1/neighborhoods/${PIANTINI_ID}`) {
        return makeNeighborhood();
      }
      if (path === `/api/v1/neighborhoods/${NACO_ID}`) {
        return makeNeighborhood({
          id: NACO_ID,
          name: 'Naco',
          slug: 'naco',
          ruler: { id: ME_ID, handle: 'rowlis.run', zonesOwned: 4, since: '2026-12-18T12:00:00Z' },
          top: [{ rank: 1, id: ME_ID, handle: 'rowlis.run', zonesOwned: 4 }],
          myZonesOwned: 4,
          myRank: 1,
        });
      }
      if (path === '/api/v1/me/neighborhoods') {
        return mineList;
      }
      throw new Error(`Unexpected path ${path}`);
    });

    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });
    const view = renderRouter(routes, { initialUrl: `/neighborhood/${PIANTINI_ID}` });

    expect(await screen.findByTestId('neighborhood-name')).toHaveTextContent('Piantini');
    expect(screen.getByTestId('neighborhood-boundary-drawing')).toBeTruthy();
    expect(screen.getByTestId('neighborhood-crown-title')).toHaveTextContent(
      '@ana_corre lleva la corona',
    );
    expect(screen.getByTestId('neighborhood-crown-detail')).toHaveTextContent(
      '5 zonas dominadas · desde el 18 dic 2026',
    );
    expect(screen.getByTestId('neighborhood-my-zones-value')).toHaveTextContent('3');
    expect(screen.getByTestId('neighborhood-my-rank-value')).toHaveTextContent('#2');
    expect(screen.getByTestId('neighborhood-my-hint')).toHaveTextContent(
      'Te faltan 3 zonas dominadas para superar la corona actual.',
    );

    // The crown has an icon that is read aloud, and the runner a "(tú)": never color alone (D-52)
    expect(screen.getByLabelText('1. @ana_corre. Lleva la corona. 5 zonas')).toBeTruthy();
    expect(screen.getByTestId('neighborhood-top-crown-1')).toBeTruthy();
    expect(screen.getByTestId('neighborhood-top-row-2')).toHaveTextContent(/@rowlis\.run \(tú\)/);

    // Tapping another neighborhood where the runner owns zones navigates to it and marks own crown
    fireEvent.press(screen.getByTestId('neighborhood-other-item-naco'));
    expect(await screen.findByTestId('neighborhood-name')).toHaveTextContent('Naco');
    expect(screen.getByTestId('neighborhood-crown-title')).toHaveTextContent('Llevas la corona');
    expect(screen.getByTestId('neighborhood-my-hint')).toHaveTextContent(
      /Llevas la corona de este barrio\./,
    );
    view.unmount();
  });

  it('uses minZonesForRuler from the API when the crown is vacant instead of hardcoding 3', async () => {
    jest.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === `/api/v1/neighborhoods/${PIANTINI_ID}`) {
        return makeNeighborhood({
          ruler: null,
          minZonesForRuler: 4,
          top: [],
          myZonesOwned: 0,
          myRank: null,
        });
      }
      if (path === '/api/v1/me/neighborhoods') {
        return [];
      }
      throw new Error(`Unexpected path ${path}`);
    });

    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });
    const view = renderRouter(routes, { initialUrl: `/neighborhood/${PIANTINI_ID}` });

    expect(await screen.findByTestId('neighborhood-crown-title')).toHaveTextContent(
      'Corona vacante',
    );
    expect(screen.getByTestId('neighborhood-crown-detail')).toHaveTextContent(
      'Domina al menos 4 zonas de este barrio para ganarla.',
    );
    expect(screen.getByTestId('neighborhood-my-rank-value')).toHaveTextContent('Sin puesto');
    // The card of the crown already says how many zones are missing
    expect(screen.queryByTestId('neighborhood-my-hint')).toBeNull();
    expect(screen.getByTestId('neighborhood-standings-empty')).toBeTruthy();
    view.unmount();
  });

  it('blocks malformed neighborhood IDs without calling the API and redirects unauthenticated links', async () => {
    const getSpy = jest.spyOn(apiClient, 'get');

    // Unauthenticated deep link redirects to welcome with zero API requests
    const unauthView = renderRouter(routes, { initialUrl: `/neighborhood/${PIANTINI_ID}` });
    await waitFor(() => {
      expect(unauthView.getPathname()).toBe('/welcome');
    });
    expect(getSpy).not.toHaveBeenCalled();
    unauthView.unmount();

    // Authenticated malformed ID never calls /api/v1/neighborhoods/{id}
    getSpy.mockImplementation(async (path) => {
      if (path === '/api/v1/me/neighborhoods') {
        return [];
      }
      throw new Error(`Unexpected path ${path}`);
    });

    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });
    const malformedView = renderRouter(routes, { initialUrl: '/neighborhood/..%2Fme' });

    expect(await screen.findByTestId('neighborhood-not-found')).toHaveTextContent(
      /Este barrio no existe\./,
    );
    expect(
      getSpy.mock.calls.some(([calledPath]) => calledPath.startsWith('/api/v1/neighborhoods/')),
    ).toBe(false);
    malformedView.unmount();
  });

  it('renders not-found on 404 and recovers on retry after a 500 error', async () => {
    let shouldFailWith500 = true;
    const NOT_EXISTING_ID = '99999999-41b3-544d-96c5-9c7484e57792';

    jest.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/api/v1/me/neighborhoods') {
        return [];
      }
      if (path === `/api/v1/neighborhoods/${NOT_EXISTING_ID}`) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND' });
      }
      if (path === `/api/v1/neighborhoods/${PIANTINI_ID}`) {
        if (shouldFailWith500) {
          throw new ApiError({ status: 500, code: 'INTERNAL_ERROR' });
        }
        return makeNeighborhood();
      }
      throw new Error(`Unexpected path ${path}`);
    });

    await act(async () => {
      await sessionStore.getState().setSession(SESSION);
    });

    const view404 = renderRouter(routes, { initialUrl: `/neighborhood/${NOT_EXISTING_ID}` });
    expect(await screen.findByTestId('neighborhood-not-found')).toBeTruthy();
    view404.unmount();

    const view500 = renderRouter(routes, { initialUrl: `/neighborhood/${PIANTINI_ID}` });
    expect(await screen.findByTestId('neighborhood-load-error')).toBeTruthy();

    shouldFailWith500 = false;
    fireEvent.press(screen.getByTestId('neighborhood-retry-button'));
    expect(await screen.findByTestId('neighborhood-name')).toHaveTextContent('Piantini');
    view500.unmount();
  });
});
