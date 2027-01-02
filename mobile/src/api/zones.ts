import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import { ApiError } from './errors';
import type { components } from './schema';

export type ZoneDetail = components['schemas']['ZoneDetailResponse'];
export type ZoneFeature = components['schemas']['ZoneFeature'];
export type ZoneFeatureCollection = components['schemas']['ZoneFeatureCollection'];
export type ZoneProperties = components['schemas']['ZoneProperties'];
export type ZoneStatus = components['schemas']['ZoneStatus'];
export type ZoneRunner = components['schemas']['ZoneRunnerResponse'];
export type ZoneSubCell = components['schemas']['SubCellResponse'];
export type ZoneGeometry = components['schemas']['ZoneGeometry'];
export type OwnedZone = components['schemas']['OwnedZoneItem'];
export type ZoneEvent = components['schemas']['ZoneEventResponse'];

/** A zone travels as its H3 index in lowercase hexadecimal (LLD §3.3), 15 characters. */
const ZONE_H3_PATTERN = /^[0-9a-f]{15}$/i;

/** P-13 groups repeated defenses and shows a few rows, so it asks for the API maximum (LLD §3.3). */
export const ZONE_EVENTS_LIMIT = 50;

/** Keep bbox responses fresh for 30 s to avoid redundant fetches while panning back and forth. */
export const ZONES_BBOX_STALE_MS = 30_000;

/**
 * Route params can come from a deep link, so only well-formed H3 indexes reach the API path.
 * The server still checks that it is a valid cell of the zone resolution (`400` in `errors.h3`).
 */
export function isValidZoneH3(value: unknown): value is string {
  return typeof value === 'string' && ZONE_H3_PATTERN.test(value);
}

export function zoneDetailQueryKey(h3: string) {
  return ['zones', h3] as const;
}

export function zoneEventsQueryKey(h3: string) {
  return ['zones', h3, 'events'] as const;
}

export function zonesByBboxQueryKey(bbox: string) {
  return ['zones', 'bbox', bbox] as const;
}

/** Returns true when `GET /zones?bbox=` rejected the area because the runner zoomed out too far. */
export function isBboxTooLargeError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'BBOX_TOO_LARGE';
}

export function fetchZoneDetail(
  h3: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ZoneDetail> {
  return client.get<ZoneDetail>(`/api/v1/zones/${encodeURIComponent(h3.toLowerCase())}`, {
    signal,
  });
}

/** P-13 (CTZ-54, RF-22): ownership changes of a zone, newest first. */
export function fetchZoneEvents(
  h3: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ZoneEvent[]> {
  return client.get<ZoneEvent[]>(`/api/v1/zones/${encodeURIComponent(h3.toLowerCase())}/events`, {
    query: { limit: ZONE_EVENTS_LIMIT },
    signal,
  });
}

/** P-07 (CTZ-43, RF-19): GeoJSON FeatureCollection of H3 zones intersecting the visible bbox. */
export function fetchZonesByBbox(
  bbox: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ZoneFeatureCollection> {
  return client.get<ZoneFeatureCollection>('/api/v1/zones', {
    query: { bbox },
    signal,
  });
}

/** P-13 (CTZ-44): one zone with its 7 sub-cells, the runner's progress, owner and top 5. */
export function useZoneDetailQuery(h3: string | undefined) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const safeH3 = isValidZoneH3(h3) ? h3.toLowerCase() : undefined;
  return useQuery({
    queryKey: zoneDetailQueryKey(safeH3 ?? 'invalid'),
    queryFn: ({ signal }) => fetchZoneDetail(safeH3!, apiClient, signal),
    enabled: isAuthenticated && safeH3 !== undefined,
  });
}

/** P-13 (CTZ-54): history of the zone. Its own query, so a failure never hides the zone. */
export function useZoneEventsQuery(h3: string | undefined) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const safeH3 = isValidZoneH3(h3) ? h3.toLowerCase() : undefined;
  return useQuery({
    queryKey: zoneEventsQueryKey(safeH3 ?? 'invalid'),
    queryFn: ({ signal }) => fetchZoneEvents(safeH3!, apiClient, signal),
    enabled: isAuthenticated && safeH3 !== undefined,
  });
}

/** My owned zones, with the ones I could lose soon (`isAtRisk`, decided by the server). */
export function useMyOwnedZonesQuery(enabled = true) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery({
    queryKey: ['me', 'owned-zones'],
    queryFn: ({ signal }) => apiClient.get<OwnedZone[]>('/api/v1/me/owned-zones', { signal }),
    enabled: isAuthenticated && enabled,
    staleTime: ZONES_BBOX_STALE_MS,
  });
}

/** P-07 (CTZ-43): loads H3 zones for the active debounced viewport bbox without flashing empty. */
export function useZonesByBboxQuery(bbox: string | null, enabled = true) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const hasBbox = typeof bbox === 'string' && bbox.length > 0;

  return useQuery({
    queryKey: zonesByBboxQueryKey(hasBbox ? bbox : 'none'),
    queryFn: ({ signal }) => fetchZonesByBbox(bbox!, apiClient, signal),
    enabled: isAuthenticated && enabled && hasBbox,
    staleTime: ZONES_BBOX_STALE_MS,
    placeholderData: keepPreviousData,
  });
}
