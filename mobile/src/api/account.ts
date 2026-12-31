import { useMutation } from '@tanstack/react-query';

import { sessionStore } from '@/state';

import { apiClient, getDefaultDeviceLabel } from './client';
import type { components } from './schema';

type AuthResponse = components['schemas']['AuthResponse'];
export type DeleteMyAccountRequest = components['schemas']['DeleteMyAccountRequest'];

export type ChangePasswordInput = { currentPassword: string; newPassword: string };

export const DATA_EXPORT_PATH = '/api/v1/me/export';

/** Closes every other session; this phone goes on with the new one the API answers. */
export function useChangePasswordMutation() {
  return useMutation({
    mutationFn: async (input: ChangePasswordInput) => {
      const session = await apiClient.put<AuthResponse>('/api/v1/me/password', {
        ...input,
        device: getDefaultDeviceLabel(),
      });
      await sessionStore.getState().setSession(session);
    },
  });
}

/** Blocks the account at once and signs this phone out; the server erases the data within 24 h. */
export function useDeleteMyAccountMutation() {
  return useMutation({
    mutationFn: async (request: DeleteMyAccountRequest) => {
      await apiClient.request('/api/v1/me', { method: 'DELETE', body: request });
      await sessionStore.getState().clearSession('manual');
    },
  });
}
