import { useQuery } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type NeighborhoodFeatureCollection = components['schemas']['NeighborhoodFeatureCollection'];
export type NeighborhoodSummary = components['schemas']['NeighborhoodProperties'];

export const neighborhoodsQueryKey = ['neighborhoods', 'all'] as const;

/**
 * Every neighborhood, for the P-23 selector: `GET /neighborhoods` without `bbox` returns all of
 * them (the 6 of D-72) sorted by name. Only the `properties` are kept; the selector does not draw
 * the boundaries.
 */
export async function fetchAllNeighborhoods(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<NeighborhoodSummary[]> {
  const collection = await client.get<NeighborhoodFeatureCollection>('/api/v1/neighborhoods', {
    signal,
  });
  return collection.features
    .map((feature) => feature.properties)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function useAllNeighborhoodsQuery(enabled = true) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery({
    queryKey: neighborhoodsQueryKey,
    queryFn: ({ signal }) => fetchAllNeighborhoods(apiClient, signal),
    enabled: isAuthenticated && enabled,
  });
}
