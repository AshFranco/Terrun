import { useQuery } from '@tanstack/react-query';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type PublicSettings = components['schemas']['PublicSettingsResponse'];

export const publicSettingsQueryKey = ['settings', 'public'] as const;

/** The game parameters change rarely (admin only, D-76): five minutes is fresh enough. */
const PUBLIC_SETTINGS_STALE_MS = 5 * 60_000;

/**
 * The public game parameters (`GET /settings/public`, no token): conquest threshold, ownership
 * window and the rest. The app never hardcodes them (team rule 4); P-23 uses them in its help
 * texts.
 */
export function fetchPublicSettings(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<PublicSettings> {
  return client.get<PublicSettings>('/api/v1/settings/public', { auth: false, signal });
}

export function usePublicSettingsQuery() {
  return useQuery({
    queryKey: publicSettingsQueryKey,
    queryFn: ({ signal }) => fetchPublicSettings(apiClient, signal),
    staleTime: PUBLIC_SETTINGS_STALE_MS,
  });
}
