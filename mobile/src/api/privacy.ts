import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from './client';
import type { components } from './schema';

export type PrivacyZone = components['schemas']['PrivacyZoneResponse'];
export type CreatePrivacyZoneRequest = components['schemas']['CreatePrivacyZoneRequest'];
export type RunnerSummary = components['schemas']['RunnerSummaryResponse'];

const PRIVACY_ZONES_PATH = '/api/v1/me/privacy-zones';
const BLOCKED_USERS_PATH = '/api/v1/me/blocked-users';

export const privacyZonesQueryKey = ['me', 'privacy-zones'] as const;
export const blockedUsersQueryKey = ['me', 'blocked-users'] as const;

export function usePrivacyZonesQuery() {
  return useQuery({
    queryKey: privacyZonesQueryKey,
    queryFn: ({ signal }) => apiClient.get<PrivacyZone[]>(PRIVACY_ZONES_PATH, { signal }),
  });
}

export function useCreatePrivacyZoneMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (request: CreatePrivacyZoneRequest) =>
      apiClient.post<PrivacyZone>(PRIVACY_ZONES_PATH, request),
    onSuccess: () => qc.invalidateQueries({ queryKey: privacyZonesQueryKey }),
  });
}

export function useDeletePrivacyZoneMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`${PRIVACY_ZONES_PATH}/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: privacyZonesQueryKey }),
  });
}

export function useBlockedUsersQuery() {
  return useQuery({
    queryKey: blockedUsersQueryKey,
    queryFn: ({ signal }) => apiClient.get<RunnerSummary[]>(BLOCKED_USERS_PATH, { signal }),
  });
}

export function useUnblockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiClient.delete(`/api/v1/users/${userId}/block`),
    // The unblocked runner shows up again in the feed
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: blockedUsersQueryKey }),
        qc.invalidateQueries({ queryKey: ['feed'] }),
      ]),
  });
}
