import { useQuery } from '@tanstack/react-query';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type PublicSettings = components['schemas']['PublicSettingsResponse'];

/**
 * Game parameters the app needs (LLD §3.3, `system_setting` rows marked public). The app never
 * hard-codes them (guía §8.4): it reads them here. They change rarely, so they are cached for an hour.
 */
export const PUBLIC_SETTINGS_STALE_MS = 60 * 60 * 1000;

export const publicSettingsQueryKey = ['settings', 'public'] as const;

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
