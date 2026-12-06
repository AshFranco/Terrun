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
  requestPasswordReset,
  resendVerificationEmail,
  resetPasswordWithCode,
  useCurrentLegalDocumentsQuery,
  useForgotPasswordMutation,
  useLoginMutation,
  useLogoutMutation,
  useRegisterMutation,
  useResendVerificationMutation,
  useResetPasswordMutation,
  useVerifyEmailMutation,
  verifyEmailCode,
  type ForgotPasswordInput,
  type LegalDocument,
  type LoginInput,
  type RegisterInput,
  type ResendVerificationInput,
  type ResetPasswordInput,
  type VerifyEmailInput,
} from './auth';

export {
  deleteMyProfilePhoto,
  fetchMe,
  fetchMySummary,
  fetchMyTerritory,
  mySummaryQueryKey,
  myTerritoryQueryKey,
  updateMyProfile,
  uploadMyProfilePhoto,
  useDeleteProfilePhotoMutation,
  useMeQuery,
  useMySummaryQuery,
  useMyTerritoryQuery,
  useUpdateProfileMutation,
  useUploadProfilePhotoMutation,
  type MeResponse,
  type PeriodTotals,
  type PhotoUploadUrlRequest,
  type PhotoUploadUrlResponse,
  type PreparedProfilePhoto,
  type SetPhotoRequest,
  type SummaryPeriod,
  type SummaryResponse,
  type TerritorySummaryResponse,
  type UpdateProfileRequest,
} from './profile';
