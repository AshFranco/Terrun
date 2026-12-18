import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSessionStore } from '@/state';

import { meQueryKey } from './auth';
import { apiClient, type ApiClient, type FetchLike } from './client';
import { ApiError, NetworkError } from './errors';
import type { components } from './schema';

export type MeResponse = components['schemas']['MeResponse'];
export type UnitSystem = components['schemas']['UnitSystem'];
export type UpdateProfileRequest = components['schemas']['UpdateProfileRequest'];
export type UpdatePreferencesRequest = components['schemas']['UpdatePreferencesRequest'];
export type PhotoUploadUrlRequest = components['schemas']['PhotoUploadUrlRequest'];
export type PhotoUploadUrlResponse = components['schemas']['PhotoUploadUrlResponse'];
export type SetPhotoRequest = components['schemas']['SetPhotoRequest'];
export type SummaryPeriod = components['schemas']['SummaryPeriod'];
export type PeriodTotals = components['schemas']['PeriodTotals'];
export type SummaryResponse = components['schemas']['SummaryResponse'];
export type TerritorySummaryResponse = components['schemas']['TerritorySummaryResponse'];
export type XpReason = components['schemas']['XpReason'];
export type XpMovement = components['schemas']['XpMovement'];
export type XpResponse = components['schemas']['XpResponse'];

export const myTerritoryQueryKey = ['me', 'territory'] as const;

export function mySummaryQueryKey(period: SummaryPeriod) {
  return ['me', 'summary', period] as const;
}

export function myXpQueryKey(limit: number = 20) {
  return ['me', 'xp', limit] as const;
}

export type PreparedProfilePhoto = {
  bytes: ArrayBuffer;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  uri: string;
};

export function fetchMe(client: ApiClient = apiClient, signal?: AbortSignal): Promise<MeResponse> {
  return client.get<MeResponse>('/api/v1/me', { signal });
}

export function fetchMySummary(
  period: SummaryPeriod,
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<SummaryResponse> {
  return client.get<SummaryResponse>('/api/v1/me/summary', {
    query: { period },
    signal,
  });
}

export function fetchMyTerritory(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<TerritorySummaryResponse> {
  return client.get<TerritorySummaryResponse>('/api/v1/me/territory', { signal });
}

export function fetchMyXp(
  params?: { limit?: number; cursor?: number },
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<XpResponse> {
  return client.get<XpResponse>('/api/v1/me/xp', {
    query: {
      limit: params?.limit,
      cursor: params?.cursor,
    },
    signal,
  });
}

export function updateMyProfile(
  patch: UpdateProfileRequest,
  client: ApiClient = apiClient,
): Promise<MeResponse> {
  return client.patch<MeResponse>('/api/v1/me/profile', patch);
}

export function updateMyPreferences(
  preferences: UpdatePreferencesRequest,
  client: ApiClient = apiClient,
): Promise<MeResponse> {
  return client.put<MeResponse>('/api/v1/me/preferences', preferences);
}

function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function sanitizeBucketHeaders(rawHeaders: Record<string, string>): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    const lower = key.toLowerCase();
    if (lower === 'authorization' || lower === 'cookie') {
      continue;
    }
    safe[key] = value;
  }
  return safe;
}

/**
 * Three-step R2 upload (`CTZ-105`, `LLD §3.3`, `D-50`):
 * 1. Request a presigned PUT URL signed for the exact `contentType` and `sizeBytes`.
 * 2. Upload the resized binary directly to R2 over HTTPS without sending the Terrun JWT.
 * 3. Confirm the key via `PUT /api/v1/me/photo` so the server validates and deletes any previous photo.
 */
export async function uploadMyProfilePhoto(
  photo: PreparedProfilePhoto,
  client: ApiClient = apiClient,
  bucketFetch: FetchLike = (input, init) => fetch(input, init),
): Promise<MeResponse> {
  const uploadUrlPayload: PhotoUploadUrlRequest = {
    contentType: photo.contentType,
    sizeBytes: photo.bytes.byteLength,
  };

  const presigned = await client.post<PhotoUploadUrlResponse>(
    '/api/v1/me/photo/upload-url',
    uploadUrlPayload,
  );

  if (!isSafeHttpsUrl(presigned.uploadUrl)) {
    throw new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE' });
  }

  let putResponse: Response;
  try {
    putResponse = await bucketFetch(presigned.uploadUrl, {
      method: presigned.method || 'PUT',
      headers: {
        'Content-Type': photo.contentType,
        ...sanitizeBucketHeaders(presigned.headers),
      },
      body: photo.bytes,
    });
  } catch (error) {
    throw new NetworkError(error);
  }

  if (!putResponse.ok) {
    throw new ApiError({
      status: putResponse.status >= 500 ? 503 : 400,
      code: putResponse.status >= 500 ? 'SERVICE_UNAVAILABLE' : 'VALIDATION_ERROR',
    });
  }

  const confirmPayload: SetPhotoRequest = { key: presigned.key };
  return client.put<MeResponse>('/api/v1/me/photo', confirmPayload);
}

export function deleteMyProfilePhoto(client: ApiClient = apiClient): Promise<void> {
  return client.delete<void>('/api/v1/me/photo');
}

export function useMeQuery() {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');

  return useQuery({
    queryKey: meQueryKey,
    queryFn: ({ signal }) => fetchMe(apiClient, signal),
    enabled: isAuthenticated,
  });
}

export function useMySummaryQuery(period: SummaryPeriod) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');

  return useQuery({
    queryKey: mySummaryQueryKey(period),
    queryFn: ({ signal }) => fetchMySummary(period, apiClient, signal),
    enabled: isAuthenticated,
  });
}

export function useMyTerritoryQuery() {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');

  return useQuery({
    queryKey: myTerritoryQueryKey,
    queryFn: ({ signal }) => fetchMyTerritory(apiClient, signal),
    enabled: isAuthenticated,
  });
}

export function useMyXpQuery(limit: number = 20, options?: { enabled?: boolean }) {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const extraEnabled = options?.enabled ?? true;

  return useQuery({
    queryKey: myXpQueryKey(limit),
    queryFn: ({ signal }) => fetchMyXp({ limit }, apiClient, signal),
    enabled: isAuthenticated && extraEnabled,
  });
}

export function useUpdateProfileMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (patch: UpdateProfileRequest) => updateMyProfile(patch),
    onSuccess: (updated) => {
      qc.setQueryData(meQueryKey, updated);
    },
  });
}

export function useUpdatePreferencesMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (preferences: UpdatePreferencesRequest) => updateMyPreferences(preferences),
    onSuccess: (updated) => {
      qc.setQueryData(meQueryKey, updated);
    },
  });
}

export function useUploadProfilePhotoMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (photo: PreparedProfilePhoto) => uploadMyProfilePhoto(photo),
    onSuccess: (updated) => {
      qc.setQueryData(meQueryKey, updated);
    },
  });
}

export function useDeleteProfilePhotoMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => deleteMyProfilePhoto(),
    onSuccess: async () => {
      qc.setQueryData<MeResponse | undefined>(meQueryKey, (previous) =>
        previous
          ? {
              ...previous,
              profile: { ...previous.profile, photoUrl: null },
            }
          : undefined,
      );
      await qc.invalidateQueries({ queryKey: meQueryKey });
    },
  });
}
