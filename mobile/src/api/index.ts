import type { components, operations, paths } from './schema';

export type { components, operations, paths };

export {
  ApiError,
  formatErrorCodeMessage,
  getUserErrorMessage,
  isKnownErrorCode,
  NetworkError,
  parseApiProblem,
  parseRetryAfterHeader,
  type ApiErrorInit,
  type ApiProblem,
  type ErrorCode,
  type FieldErrors,
} from './errors';

export {
  apiClient,
  createApiClient,
  DEFAULT_API_BASE_URL,
  getAppVersion,
  getDefaultDeviceLabel,
  resolveApiBaseUrl,
  type ApiClient,
  type ApiClientConfig,
  type ApiRequestOptions,
  type FetchLike,
  type QueryParams,
  type QueryParamValue,
} from './client';

export { createAppQueryClient, queryClient } from './queryClient';

export {
  fetchCurrentLegalDocuments,
  legalDocumentsQueryKey,
  loginWithPassword,
  meQueryKey,
  registerAccount,
  resendVerificationEmail,
  useCurrentLegalDocumentsQuery,
  useLoginMutation,
  useRegisterMutation,
  useResendVerificationMutation,
  useVerifyEmailMutation,
  verifyEmailCode,
  type LegalDocument,
  type LoginInput,
  type RegisterInput,
  type ResendVerificationInput,
  type VerifyEmailInput,
} from './auth';

export {
  deleteMyProfilePhoto,
  fetchMe,
  updateMyProfile,
  uploadMyProfilePhoto,
  useDeleteProfilePhotoMutation,
  useMeQuery,
  useUpdateProfileMutation,
  useUploadProfilePhotoMutation,
  type MeResponse,
  type PhotoUploadUrlRequest,
  type PhotoUploadUrlResponse,
  type PreparedProfilePhoto,
  type SetPhotoRequest,
  type UpdateProfileRequest,
} from './profile';
