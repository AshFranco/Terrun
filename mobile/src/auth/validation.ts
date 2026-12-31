import { ApiError, getUserErrorMessage } from '@/api';
import { t } from '@/i18n';

export const DISPLAY_NAME_MAX_LENGTH = 60;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const VERIFICATION_CODE_LENGTH = 6;
export const RESEND_COOLDOWN_SECONDS = 60;

// Matches backend `AuthRules.HandlePattern`: 3-30 chars [a-z0-9._], cannot start or end with "."
const HANDLE_PATTERN = /^(?!\.)(?!.*\.$)[a-z0-9._]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIX_DIGIT_CODE_PATTERN = /^[0-9]{6}$/;

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function sanitizeVerificationCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, VERIFICATION_CODE_LENGTH);
}

export function sanitizeEmailParam(raw: string | string[] | undefined): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim().slice(0, EMAIL_MAX_LENGTH);
}

export type RegisterFormValues = {
  displayName: string;
  handle: string;
  email: string;
  password: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
};

export type RegisterFieldErrors = Partial<
  Record<'displayName' | 'handle' | 'email' | 'password' | 'consents', string>
>;

export function validateRegisterForm(values: RegisterFormValues): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  const trimmedName = values.displayName.trim();
  const normalizedHandle = normalizeHandle(values.handle);
  const trimmedEmail = values.email.trim();

  if (trimmedName.length === 0) {
    errors.displayName = t('auth.validation.displayNameRequired');
  } else if (trimmedName.length > DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = t('auth.validation.displayNameTooLong');
  }

  if (!HANDLE_PATTERN.test(normalizedHandle)) {
    errors.handle = t('auth.validation.handleInvalid');
  }

  if (trimmedEmail.length === 0) {
    errors.email = t('auth.validation.emailRequired');
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = t('auth.validation.emailInvalid');
  }

  if (values.password.length === 0) {
    errors.password = t('auth.validation.passwordRequired');
  } else if (
    values.password.length < PASSWORD_MIN_LENGTH ||
    values.password.length > PASSWORD_MAX_LENGTH
  ) {
    errors.password = t('auth.validation.passwordLength');
  }

  if (!values.acceptedTerms || !values.acceptedPrivacy) {
    errors.consents = t('auth.validation.consentsRequired');
  }

  return errors;
}

export type LoginFieldErrors = Partial<Record<'email' | 'password', string>>;

export function validateLoginForm(email: string, password: string): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    errors.email = t('auth.validation.emailRequired');
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = t('auth.validation.emailInvalid');
  }

  if (password.length === 0) {
    errors.password = t('auth.validation.passwordRequired');
  }

  return errors;
}

export type VerifyEmailFieldErrors = Partial<Record<'email' | 'code', string>>;

export function validateVerifyEmailForm(email: string, code: string): VerifyEmailFieldErrors {
  const errors: VerifyEmailFieldErrors = {};
  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    errors.email = t('auth.validation.emailRequired');
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = t('auth.validation.emailInvalid');
  }

  if (!SIX_DIGIT_CODE_PATTERN.test(code.trim())) {
    errors.code = t('auth.validation.codeInvalidFormat');
  }

  return errors;
}

export type ForgotPasswordFieldErrors = Partial<Record<'email', string>>;

export function validateForgotPasswordForm(email: string): ForgotPasswordFieldErrors {
  const errors: ForgotPasswordFieldErrors = {};
  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    errors.email = t('auth.validation.emailRequired');
  } else if (trimmedEmail.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = t('auth.validation.emailInvalid');
  }

  return errors;
}

export type ResetPasswordFormValues = {
  email: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
};

export type ResetPasswordFieldErrors = Partial<
  Record<'email' | 'code' | 'newPassword' | 'confirmPassword', string>
>;

/** Rules of a new password and its repetition, shared by P-05 and P-32. */
export function validateNewPassword(values: {
  newPassword: string;
  confirmPassword: string;
}): Pick<ResetPasswordFieldErrors, 'newPassword' | 'confirmPassword'> {
  const errors: Pick<ResetPasswordFieldErrors, 'newPassword' | 'confirmPassword'> = {};
  if (values.newPassword.length === 0) {
    errors.newPassword = t('auth.validation.passwordRequired');
  } else if (
    values.newPassword.length < PASSWORD_MIN_LENGTH ||
    values.newPassword.length > PASSWORD_MAX_LENGTH
  ) {
    errors.newPassword = t('auth.validation.passwordLength');
  }

  if (values.confirmPassword.length === 0) {
    errors.confirmPassword = t('auth.validation.confirmPasswordRequired');
  } else if (values.confirmPassword !== values.newPassword) {
    errors.confirmPassword = t('auth.validation.passwordsDoNotMatch');
  }

  return errors;
}

export function validateResetPasswordForm(
  values: ResetPasswordFormValues,
): ResetPasswordFieldErrors {
  const errors: ResetPasswordFieldErrors = {};
  const trimmedEmail = values.email.trim();

  if (trimmedEmail.length === 0) {
    errors.email = t('auth.validation.emailRequired');
  } else if (trimmedEmail.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = t('auth.validation.emailInvalid');
  }

  if (!SIX_DIGIT_CODE_PATTERN.test(values.code.trim())) {
    errors.code = t('auth.validation.codeInvalidFormat');
  }

  return { ...errors, ...validateNewPassword(values) };
}

export type MappedAuthError = {
  fieldErrors: Partial<
    Record<
      'displayName' | 'handle' | 'email' | 'password' | 'newPassword' | 'consents' | 'code',
      string
    >
  >;
  bannerMessage: string | null;
};

/**
 * Translates backend `ApiError` responses into Spanish field errors and/or a form-level alert (`CTZ-106`).
 * Developer `detail` strings from the server are never displayed directly.
 */
export function mapAuthApiError(error: unknown): MappedAuthError {
  if (!(error instanceof ApiError)) {
    return { fieldErrors: {}, bannerMessage: getUserErrorMessage(error) };
  }

  if (error.code === 'EMAIL_ALREADY_REGISTERED') {
    return { fieldErrors: { email: error.userMessage }, bannerMessage: null };
  }

  if (error.code === 'HANDLE_TAKEN') {
    return { fieldErrors: { handle: error.userMessage }, bannerMessage: null };
  }

  if (error.code === 'CONSENT_REQUIRED') {
    return { fieldErrors: { consents: error.userMessage }, bannerMessage: null };
  }

  if (error.code === 'VERIFICATION_CODE_INVALID') {
    return { fieldErrors: { code: error.userMessage }, bannerMessage: null };
  }

  if (error.code === 'VALIDATION_ERROR') {
    const fieldErrors: MappedAuthError['fieldErrors'] = {};
    if (error.fieldErrors.displayName) {
      fieldErrors.displayName = t('auth.validation.displayNameRequired');
    }
    if (error.fieldErrors.handle) {
      fieldErrors.handle = t('auth.validation.handleInvalid');
    }
    if (error.fieldErrors.email) {
      fieldErrors.email = t('auth.validation.emailInvalid');
    }
    if (error.fieldErrors.password) {
      fieldErrors.password = t('auth.validation.passwordRejected');
    }
    if (error.fieldErrors.newPassword) {
      fieldErrors.newPassword = t('auth.validation.passwordRejected');
    }
    if (error.fieldErrors.acceptedLegalDocumentIds) {
      fieldErrors.consents = t('auth.validation.consentsRequired');
    }
    if (error.fieldErrors.code) {
      fieldErrors.code = t('auth.validation.codeInvalidFormat');
    }

    const hasMappedField = Object.keys(fieldErrors).length > 0;
    return {
      fieldErrors,
      bannerMessage: hasMappedField ? null : error.userMessage,
    };
  }

  return { fieldErrors: {}, bannerMessage: error.userMessage };
}
