import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient, type ApiClient } from './client';
import type { components } from './schema';

export type RecordType = components['schemas']['RecordType'];
export type PersonalRecord = components['schemas']['PersonalRecordResponse'];
export type Shoe = components['schemas']['ShoeResponse'];
export type CreateShoeRequest = components['schemas']['CreateShoeRequest'];
export type UpdateShoeRequest = components['schemas']['UpdateShoeRequest'];

const PERSONAL_RECORDS_PATH = '/api/v1/me/personal-records';
const SHOES_PATH = '/api/v1/me/shoes';

// Under ['me'], so uploading or deleting an activity refreshes both
export const personalRecordsQueryKey = ['me', 'personal-records'] as const;
export const shoesQueryKey = ['me', 'shoes'] as const;

export function fetchPersonalRecords(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<PersonalRecord[]> {
  return client.get<PersonalRecord[]>(PERSONAL_RECORDS_PATH, { signal });
}

export function fetchShoes(client: ApiClient = apiClient, signal?: AbortSignal): Promise<Shoe[]> {
  return client.get<Shoe[]>(SHOES_PATH, { signal });
}

export function usePersonalRecordsQuery() {
  return useQuery({
    queryKey: personalRecordsQueryKey,
    queryFn: ({ signal }) => fetchPersonalRecords(apiClient, signal),
  });
}

export function useShoesQuery() {
  return useQuery({
    queryKey: shoesQueryKey,
    queryFn: ({ signal }) => fetchShoes(apiClient, signal),
  });
}

// Only one shoe is the default, so any change can move another row: the list is always read again
function useShoeMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => qc.invalidateQueries({ queryKey: shoesQueryKey }),
  });
}

export function useCreateShoeMutation() {
  return useShoeMutation((request: CreateShoeRequest) => apiClient.post<Shoe>(SHOES_PATH, request));
}

export function useUpdateShoeMutation() {
  return useShoeMutation(({ id, patch }: { id: string; patch: UpdateShoeRequest }) =>
    apiClient.patch<Shoe>(`${SHOES_PATH}/${id}`, patch),
  );
}

export function useDeleteShoeMutation() {
  return useShoeMutation((id: string) => apiClient.delete(`${SHOES_PATH}/${id}`));
}
