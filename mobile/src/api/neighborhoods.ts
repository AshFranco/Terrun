import { useQuery } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import { ApiError } from './errors';
import type { components } from './schema';

export type NeighborhoodGeometry = components['schemas']['NeighborhoodGeometry'];
export type NeighborhoodRuler = components['schemas']['NeighborhoodRulerResponse'];
export type NeighborhoodProperties = components['schemas']['NeighborhoodProperties'];
export type NeighborhoodSummary = NeighborhoodProperties;
export type NeighborhoodFeature = components['schemas']['NeighborhoodFeature'];
export type NeighborhoodFeatureCollection = components['schemas']['NeighborhoodFeatureCollection'];
export type NeighborhoodStanding = components['schemas']['NeighborhoodStandingResponse'];
export type NeighborhoodDetail = components['schemas']['NeighborhoodDetailResponse'];
export type MyNeighborhoodItem = components['schemas']['MyNeighborhoodItem'];

export type NeighborhoodBbox = Readonly<{
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Route params can arrive from a deep link or notification, so only valid UUID neighborhood IDs
 * reach the API path (`LLD §3.2`, `CTZ-95`).
 */
export function isValidNeighborhoodId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function isValidNeighborhoodBbox(
  bbox: NeighborhoodBbox | null | undefined,
): bbox is NeighborhoodBbox {
  if (!bbox) {
    return false;
  }
  const { minLon, minLat, maxLon, maxLat } = bbox;
  return (
    Number.isFinite(minLon) &&
    Number.isFinite(minLat) &&
    Number.isFinite(maxLon) &&
    Number.isFinite(maxLat) &&
    minLon >= -180 &&
    maxLon <= 180 &&
    minLon < maxLon &&
    minLat >= -90 &&
    maxLat <= 90 &&
    minLat < maxLat
  );
}

export function formatNeighborhoodBbox(bbox: NeighborhoodBbox): string {
  return `${bbox.minLon},${bbox.minLat},${bbox.maxLon},${bbox.maxLat}`;
}

export const neighborhoodsQueryKey = ['neighborhoods', 'all'] as const;

export function mapNeighborhoodsQueryKey(bboxKey: string) {
  return ['neighborhoods', 'map', bboxKey] as const;
}

/**
 * Keyed under `['me', ...]` and scoped by `userId` so personalized fields (`myZonesOwned`, `myRank`)
 * never leak across runner sessions.
 */
export function neighborhoodDetailQueryKey(id: string, userId?: string | null) {
  return ['me', 'neighborhoods', 'detail', userId ?? 'anonymous', id.toLowerCase()] as const;
}

export function myNeighborhoodsQueryKey(userId?: string | null) {
  return ['me', 'neighborhoods', 'mine', userId ?? 'anonymous'] as const;
}

export function fetchMapNeighborhoods(
  bbox?: NeighborhoodBbox,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<NeighborhoodFeatureCollection> {
  if (bbox !== undefined && !isValidNeighborhoodBbox(bbox)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.get<NeighborhoodFeatureCollection>('/api/v1/neighborhoods', {
    ...(bbox ? { query: { bbox: formatNeighborhoodBbox(bbox) } } : {}),
    signal,
  });
}

/**
 * Lists every neighborhood without `bbox` (D-72, P-23 selector), keeping `properties` sorted by
 * Spanish name (`GET /api/v1/neighborhoods`).
 */
export async function fetchAllNeighborhoods(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<NeighborhoodSummary[]> {
  const collection = await fetchMapNeighborhoods(undefined, client, signal);
  return collection.features
    .map((feature) => feature.properties)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function fetchNeighborhoodDetail(
  id: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<NeighborhoodDetail> {
  if (!isValidNeighborhoodId(id)) {
    return Promise.reject(new ApiError({ status: 400, code: 'VALIDATION_ERROR' }));
  }

  return client.get<NeighborhoodDetail>(
    `/api/v1/neighborhoods/${encodeURIComponent(id.toLowerCase())}`,
    { signal },
  );
}

export function fetchMyNeighborhoods(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<MyNeighborhoodItem[]> {
  return client.get<MyNeighborhoodItem[]>('/api/v1/me/neighborhoods', { signal });
}

export function useAllNeighborhoodsQuery(enabled = true) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');

  return useQuery({
    queryKey: neighborhoodsQueryKey,
    queryFn: ({ signal }) => fetchAllNeighborhoods(apiClient, signal),
    enabled: isAuthenticated && enabled,
  });
}

export function useMapNeighborhoodsQuery(bbox: NeighborhoodBbox | null | undefined) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const validBbox = isValidNeighborhoodBbox(bbox) ? bbox : undefined;
  const bboxKey = validBbox ? formatNeighborhoodBbox(validBbox) : 'invalid';

  return useQuery({
    queryKey: mapNeighborhoodsQueryKey(bboxKey),
    queryFn: ({ signal }) => fetchMapNeighborhoods(validBbox!, apiClient, signal),
    enabled: isAuthenticated && validBbox !== undefined,
  });
}

/** P-34 (`CTZ-95`, `RF-23`): detail of one neighborhood with its ruler, crown threshold and top 10. */
export function useNeighborhoodDetailQuery(id: string | undefined) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const userId = useSessionStore((state) => state.user?.id ?? null);
  const validId = isValidNeighborhoodId(id) ? id.toLowerCase() : undefined;

  return useQuery({
    queryKey: neighborhoodDetailQueryKey(validId ?? 'invalid', userId),
    queryFn: ({ signal }) => fetchNeighborhoodDetail(validId!, apiClient, signal),
    enabled: isAuthenticated && validId !== undefined,
  });
}

/** `/me/neighborhoods` (`CTZ-94`, `CTZ-95`): neighborhoods where the current runner owns at least one zone. */
export function useMyNeighborhoodsQuery() {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const userId = useSessionStore((state) => state.user?.id ?? null);

  return useQuery({
    queryKey: myNeighborhoodsQueryKey(userId),
    queryFn: ({ signal }) => fetchMyNeighborhoods(apiClient, signal),
    enabled: isAuthenticated,
  });
}
