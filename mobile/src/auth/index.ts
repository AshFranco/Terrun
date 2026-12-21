export { AuthBanner, type AuthBannerProps } from './AuthBanner';
export {
  extractGoogleIdToken,
  hasCompletedPermissionsOnboarding,
  isNativeGoogleSignInAvailable,
  mapNativeGoogleSignInError,
  performNativeGoogleSignIn,
  PERMISSIONS_ONBOARDING_COMPLETED_KEY,
  readGoogleClientConfig,
  resetGoogleSignInConfigCacheForTests,
  signOutNativeGoogleSession,
  type GoogleClientConfig,
  type GooglePromptResult,
} from './googleSignIn';
export { GoogleSignInSection, type GoogleSignInSectionProps } from './GoogleSignInSection';
export { LegalConsentCheckbox, type LegalConsentCheckboxProps } from './LegalConsentCheckbox';
export { PasswordField, type PasswordFieldProps } from './PasswordField';
export {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  mapAuthApiError,
  normalizeHandle,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  sanitizeEmailParam,
  sanitizeVerificationCode,
  validateForgotPasswordForm,
  validateLoginForm,
  validateRegisterForm,
  validateResetPasswordForm,
  validateVerifyEmailForm,
  VERIFICATION_CODE_LENGTH,
  type ForgotPasswordFieldErrors,
  type LoginFieldErrors,
  type MappedAuthError,
  type RegisterFieldErrors,
  type RegisterFormValues,
  type ResetPasswordFieldErrors,
  type ResetPasswordFormValues,
  type VerifyEmailFieldErrors,
} from './validation';
