export { AuthBanner, type AuthBannerProps } from './AuthBanner';
export { LegalConsentCheckbox, type LegalConsentCheckboxProps } from './LegalConsentCheckbox';
export { PasswordField, type PasswordFieldProps } from './PasswordField';
export {
  DISPLAY_NAME_MAX_LENGTH,
  mapAuthApiError,
  normalizeHandle,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  sanitizeVerificationCode,
  validateLoginForm,
  validateRegisterForm,
  validateVerifyEmailForm,
  VERIFICATION_CODE_LENGTH,
  type LoginFieldErrors,
  type MappedAuthError,
  type RegisterFieldErrors,
  type RegisterFormValues,
  type VerifyEmailFieldErrors,
} from './validation';
