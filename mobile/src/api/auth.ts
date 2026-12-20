import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { sessionStore, type AuthResponse, type SessionStore } from '@/state';

import { apiClient, getAppVersion, getDefaultDeviceLabel, type ApiClient } from './client';
import type { components } from './schema';

export type LegalDocument = components['schemas']['LegalDocumentResponse'];
export type RegisterInput = {
  email: string;
  password: string;
  displayName: string;
  handle: string;
  acceptedLegalDocumentIds: string[];
};
export type LoginInput = {
  email: string;
  password: string;
};
export type GoogleLoginInput = {
  idToken: string;
  acceptedLegalDocumentIds?: string[];
  handle?: string;
};
export type VerifyEmailInput = components['schemas']['VerifyEmailRequest'];
export type ResendVerificationInput = components['schemas']['ResendVerificationRequest'];
export type ForgotPasswordInput = components['schemas']['ForgotPasswordRequest'];
export type ResetPasswordInput = components['schemas']['ResetPasswordRequest'];

type RegisterRequest = components['schemas']['RegisterRequest'];
type LoginRequest = components['schemas']['LoginRequest'];
type GoogleAuthRequest = components['schemas']['GoogleAuthRequest'];

export const legalDocumentsQueryKey = ['legal', 'current'] as const;
export const meQueryKey = ['me'] as const;

export function fetchCurrentLegalDocuments(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<LegalDocument[]> {
  return client.get<LegalDocument[]>('/api/v1/legal/current', { auth: false, signal });
}

export async function registerAccount(
  input: RegisterInput,
  client: ApiClient = apiClient,
  store: SessionStore = sessionStore,
): Promise<AuthResponse> {
  const payload: RegisterRequest = {
    email: input.email.trim(),
    password: input.password,
    displayName: input.displayName.trim(),
    handle: input.handle,
    acceptedLegalDocumentIds: input.acceptedLegalDocumentIds,
    appVersion: getAppVersion(),
    device: getDefaultDeviceLabel(),
  };

  const session = await client.post<AuthResponse>('/api/v1/auth/register', payload, {
    auth: false,
  });
  await store.getState().setSession(session);
  return session;
}

export async function loginWithPassword(
  input: LoginInput,
  client: ApiClient = apiClient,
  store: SessionStore = sessionStore,
): Promise<AuthResponse> {
  const payload: LoginRequest = {
    email: input.email.trim(),
    password: input.password,
    device: getDefaultDeviceLabel(),
  };

  const session = await client.post<AuthResponse>('/api/v1/auth/login', payload, {
    auth: false,
  });
  await store.getState().setSession(session);
  return session;
}

export async function loginWithGoogle(
  input: GoogleLoginInput,
  client: ApiClient = apiClient,
  store: SessionStore = sessionStore,
): Promise<AuthResponse> {
  const trimmedToken = input.idToken.trim();
  if (trimmedToken.length === 0) {
    throw new Error('Google ID token cannot be empty.');
  }

  const payload: GoogleAuthRequest = {
    idToken: trimmedToken,
    ...(input.acceptedLegalDocumentIds
      ? { acceptedLegalDocumentIds: input.acceptedLegalDocumentIds }
      : {}),
    ...(input.handle ? { handle: input.handle } : {}),
    appVersion: getAppVersion(),
    device: getDefaultDeviceLabel(),
  };

  const session = await client.post<AuthResponse>('/api/v1/auth/google', payload, {
    auth: false,
  });
  await store.getState().setSession(session);
  return session;
}

export async function verifyEmailCode(
  input: VerifyEmailInput,
  client: ApiClient = apiClient,
  store: SessionStore = sessionStore,
): Promise<void> {
  const payload: VerifyEmailInput = {
    email: input.email.trim(),
    code: input.code.trim(),
  };

  await client.post<void>('/api/v1/auth/verify-email', payload, { auth: false });
  await store.getState().markEmailVerified();
}

export function resendVerificationEmail(
  input: ResendVerificationInput,
  client: ApiClient = apiClient,
): Promise<void> {
  const payload: ResendVerificationInput = {
    email: input.email.trim(),
  };

  return client.post<void>('/api/v1/auth/resend-verification', payload, { auth: false });
}

export function requestPasswordReset(
  input: ForgotPasswordInput,
  client: ApiClient = apiClient,
): Promise<void> {
  const payload: ForgotPasswordInput = {
    email: input.email.trim(),
  };

  return client.post<void>('/api/v1/auth/forgot-password', payload, { auth: false });
}

export async function resetPasswordWithCode(
  input: ResetPasswordInput,
  client: ApiClient = apiClient,
  store: SessionStore = sessionStore,
): Promise<void> {
  const payload: ResetPasswordInput = {
    email: input.email.trim(),
    code: input.code.trim(),
    newPassword: input.newPassword,
  };

  await client.post<void>('/api/v1/auth/reset-password', payload, { auth: false });
  if (store.getState().status === 'authenticated') {
    await store.getState().clearSession('manual');
  }
}

export function useCurrentLegalDocumentsQuery() {
  return useQuery({
    queryKey: legalDocumentsQueryKey,
    queryFn: ({ signal }) => fetchCurrentLegalDocuments(apiClient, signal),
    staleTime: 5 * 60_000,
  });
}

export function useRegisterMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: RegisterInput) => registerAccount(input),
    onSuccess: () => {
      qc.removeQueries({ queryKey: meQueryKey });
    },
  });
}

export function useLoginMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: LoginInput) => loginWithPassword(input),
    onSuccess: () => {
      qc.removeQueries({ queryKey: meQueryKey });
    },
  });
}

export function useGoogleLoginMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: GoogleLoginInput) => loginWithGoogle(input),
    onSuccess: () => {
      qc.removeQueries({ queryKey: meQueryKey });
    },
  });
}

export function useVerifyEmailMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: VerifyEmailInput) => verifyEmailCode(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: meQueryKey });
    },
  });
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: (input: ResendVerificationInput) => resendVerificationEmail(input),
  });
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: (input: ForgotPasswordInput) => requestPasswordReset(input),
  });
}

export function useResetPasswordMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: ResetPasswordInput) => resetPasswordWithCode(input),
    onSuccess: () => {
      qc.clear();
    },
  });
}

export function useLogoutMutation() {
  return useMutation({
    mutationFn: () => apiClient.logout(),
  });
}
