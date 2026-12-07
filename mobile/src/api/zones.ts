import { useQuery } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type ZoneDetail = components['schemas']['ZoneDetailResponse'];
export type ZoneStatus = components['schemas']['ZoneStatus'];
export type ZoneRunner = components['schemas']['ZoneRunnerResponse'];
export type ZoneSubCell = components['schemas']['SubCellResponse'];
export type ZoneGeometry = components['schemas']['ZoneGeometry'];

/** A zone travels as its H3 index in lowercase hexadecimal (LLD §3.3), 15 characters. */
const ZONE_H3_PATTERN = /^[0-9a-f]{15}$/i;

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

export function fetchZoneDetail(
  h3: string,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<ZoneDetail> {
  return client.get<ZoneDetail>(`/api/v1/zones/${encodeURIComponent(h3.toLowerCase())}`, {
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
