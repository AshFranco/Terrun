import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import React, { type PropsWithChildren } from 'react';

import { sessionStore, type AuthResponse } from '@/state';

import * as apiModule from './index';
import {
  ApiError,
  createAppQueryClient,
  fetchAllNeighborhoods,
  fetchMapNeighborhoods,
  fetchNeighborhoodDetail,
  isValidNeighborhoodBbox,
  isValidNeighborhoodId,
  meQueryKey,
  useAllNeighborhoodsQuery,
  useMapNeighborhoodsQuery,
  useMyNeighborhoodsQuery,
  useNeighborhoodDetailQuery,
  type MyNeighborhoodItem,
  type NeighborhoodDetail,
  type NeighborhoodFeatureCollection,
} from './index';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const PIANTINI_ID = '2c1e6e11-41b3-544d-96c5-9c7484e57792';
const RUNNER_A_ID = '01937c6a-1111-7000-8000-000000000001';
const RUNNER_B_ID = '01937c6a-2222-7000-8000-000000000002';

function makeSession(userId: string, handle: string): AuthResponse {
  return {
    accessToken: `access-${handle}`,
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: `refresh-${handle}`,
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: userId,
      email: `${handle}@terrun.test`,
      displayName: handle,
      handle,
      isEmailVerified: true,
      role: 'runner',
    },
  };
}

function makeNeighborhoodDetail(myZonesOwned: number, myRank: number | null): NeighborhoodDetail {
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
            [-69.94, 18.47],
            [-69.93, 18.47],
            [-69.93, 18.48],
            [-69.94, 18.48],
            [-69.94, 18.47],
          ],
        ],
      ],
    },
    center: [-69.935, 18.475],
    ruler: {
      id: RUNNER_A_ID,
      handle: 'ana_corre',
      zonesOwned: 5,
      since: '2026-12-18T15:00:00Z',
    },
    minZonesForRuler: 3,
    top: [
      { rank: 1, id: RUNNER_A_ID, handle: 'ana_corre', zonesOwned: 5 },
      { rank: 2, id: RUNNER_B_ID, handle: 'rowlis.run', zonesOwned: 2 },
    ],
    myZonesOwned,
    myRank,
  };
}

describe('Neighborhoods API and React Query hooks (CTZ-95)', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('validates neighborhood UUIDs and bounding boxes before hitting the network', async () => {
    expect(isValidNeighborhoodId(PIANTINI_ID)).toBe(true);
    expect(isValidNeighborhoodId(PIANTINI_ID.toUpperCase())).toBe(true);
    expect(isValidNeighborhoodId('../me')).toBe(false);
    expect(isValidNeighborhoodId('piantini')).toBe(false);

    expect(
      isValidNeighborhoodBbox({ minLon: -69.96, minLat: 18.45, maxLon: -69.91, maxLat: 18.5 }),
    ).toBe(true);
    expect(
      isValidNeighborhoodBbox({ minLon: -69.91, minLat: 18.45, maxLon: -69.96, maxLat: 18.5 }),
    ).toBe(false);
    expect(
      isValidNeighborhoodBbox({ minLon: Number.NaN, minLat: 18.45, maxLon: -69.91, maxLat: 18.5 }),
    ).toBe(false);

    const getSpy = jest.spyOn(apiModule.apiClient, 'get');
    await expect(fetchNeighborhoodDetail('../me')).rejects.toBeInstanceOf(ApiError);
    await expect(
      fetchMapNeighborhoods({ minLon: 10, minLat: 10, maxLon: -10, maxLat: 20 }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('does not fire queries while unauthenticated or when params are invalid', async () => {
    const getSpy = jest.spyOn(apiModule.apiClient, 'get');
    const qc = createAppQueryClient();
    qc.setDefaultOptions({ queries: { retry: false, gcTime: 0 } });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    renderHook(() => useNeighborhoodDetailQuery(PIANTINI_ID), { wrapper });
    renderHook(() => useMyNeighborhoodsQuery(), { wrapper });
    renderHook(
      () =>
        useMapNeighborhoodsQuery({ minLon: -69.96, minLat: 18.45, maxLon: -69.91, maxLat: 18.5 }),
      { wrapper },
    );

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(RUNNER_A_ID, 'ana_corre'));
    });

    renderHook(() => useNeighborhoodDetailQuery('..%2Fme'), { wrapper });
    renderHook(() => useMapNeighborhoodsQuery({ minLon: 0, minLat: 20, maxLon: 0, maxLat: 10 }), {
      wrapper,
    });

    // Only the three valid hooks from the first render run once authenticated; the two malformed ones never fire
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(3);
    });
    expect(getSpy).not.toHaveBeenCalledWith(expect.stringContaining('..'), expect.anything());
  });

  it('fetches map features, neighborhood detail and my neighborhoods, isolating cache per user and under meQueryKey', async () => {
    const mapPayload: NeighborhoodFeatureCollection = {
      type: 'FeatureCollection',
      features: [],
    };
    const mineA: MyNeighborhoodItem[] = [
      {
        id: PIANTINI_ID,
        name: 'Piantini',
        slug: 'piantini',
        myZonesOwned: 5,
        myRank: 1,
        isRuler: true,
        ruler: {
          id: RUNNER_A_ID,
          handle: 'ana_corre',
          zonesOwned: 5,
          since: '2026-12-18T15:00:00Z',
        },
      },
    ];

    let activeUser = RUNNER_A_ID;
    const getSpy = jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/api/v1/neighborhoods') {
        return mapPayload;
      }
      if (path === `/api/v1/neighborhoods/${PIANTINI_ID}`) {
        return activeUser === RUNNER_A_ID
          ? makeNeighborhoodDetail(5, 1)
          : makeNeighborhoodDetail(0, null);
      }
      if (path === '/api/v1/me/neighborhoods') {
        return activeUser === RUNNER_A_ID ? mineA : [];
      }
      throw new Error(`Unexpected path ${path}`);
    });

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(RUNNER_A_ID, 'ana_corre'));
    });

    const qc = createAppQueryClient();
    qc.setDefaultOptions({ queries: { retry: false, gcTime: 0 } });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const detailHook = renderHook(() => useNeighborhoodDetailQuery(PIANTINI_ID.toUpperCase()), {
      wrapper,
    });
    const mineHook = renderHook(() => useMyNeighborhoodsQuery(), { wrapper });
    const mapHook = renderHook(
      () =>
        useMapNeighborhoodsQuery({ minLon: -69.96, minLat: 18.45, maxLon: -69.91, maxLat: 18.5 }),
      { wrapper },
    );

    await waitFor(() => {
      expect(detailHook.result.current.data?.myZonesOwned).toBe(5);
      expect(mineHook.result.current.data).toHaveLength(1);
      expect(mapHook.result.current.data?.type).toBe('FeatureCollection');
    });

    expect(getSpy).toHaveBeenCalledWith('/api/v1/neighborhoods', {
      query: { bbox: '-69.96,18.45,-69.91,18.5' },
      signal: expect.anything(),
    });

    // Switching to Runner B without clearing QueryClient still isolates personalized neighborhood cache by userId
    activeUser = RUNNER_B_ID;
    await act(async () => {
      await sessionStore.getState().setSession(makeSession(RUNNER_B_ID, 'rowlis.run'));
    });

    await waitFor(() => {
      expect(detailHook.result.current.data?.myZonesOwned).toBe(0);
      expect(detailHook.result.current.data?.myRank).toBeNull();
      expect(mineHook.result.current.data).toEqual([]);
    });

    // Removing meQueryKey clears both detail and mine neighborhood caches
    act(() => {
      qc.removeQueries({ queryKey: meQueryKey });
    });
    expect(qc.getQueriesData({ queryKey: ['me', 'neighborhoods'] })).toHaveLength(0);
    qc.clear();
  });

  it('lists all neighborhoods without bbox sorted by name for P-23 selector compatibility', async () => {
    const collection: NeighborhoodFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'MultiPolygon', coordinates: [] },
          properties: { id: PIANTINI_ID, name: 'Piantini', slug: 'piantini', ruler: null },
        },
        {
          type: 'Feature',
          geometry: { type: 'MultiPolygon', coordinates: [] },
          properties: {
            id: '7a9d3f44-62c1-5218-81a9-3f4a6b8c9d10',
            name: 'Naco',
            slug: 'naco',
            ruler: null,
          },
        },
      ],
    };

    const getSpy = jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(collection);
    const list = await fetchAllNeighborhoods();

    expect(getSpy).toHaveBeenCalledWith('/api/v1/neighborhoods', { signal: undefined });
    expect(list.map((item) => item.name)).toEqual(['Naco', 'Piantini']);

    await act(async () => {
      await sessionStore.getState().setSession(makeSession(RUNNER_A_ID, 'ana_corre'));
    });

    const qc = createAppQueryClient();
    qc.setDefaultOptions({ queries: { retry: false, gcTime: 0 } });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const allHook = renderHook(() => useAllNeighborhoodsQuery(true), { wrapper });
    await waitFor(() => {
      expect(allHook.result.current.data?.map((item) => item.name)).toEqual(['Naco', 'Piantini']);
    });
    qc.clear();
  });
});
