import { ApiError, getUserErrorMessage, type components } from '@/api';
import { DISPLAY_NAME_MAX_LENGTH, normalizeHandle } from '@/auth';
import { t } from '@/i18n';

export type MeProfile = components['schemas']['MeProfileResponse'];
export type Sex = components['schemas']['Sex'];
export type UpdateProfilePayload = components['schemas']['UpdateProfileRequest'];

export const BIO_MAX_LENGTH = 300;
export const CITY_MAX_LENGTH = 80;
export const WEIGHT_MIN_KG = 25;
export const WEIGHT_MAX_KG = 300;
export const HEIGHT_MIN_CM = 100;
export const HEIGHT_MAX_CM = 250;
export const MIN_ADULT_AGE_YEARS = 18;
export const PROFILE_PHOTO_TARGET_PX = 512;
export const PROFILE_PHOTO_JPEG_QUALITY = 0.75;
export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

const HANDLE_PATTERN = /^(?!\.)(?!.*\.$)[a-z0-9._]{3,30}$/;
const COUNTRY_ISO2_PATTERN = /^[A-Z]{2}$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEIGHT_DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const INTEGER_PATTERN = /^\d+$/;

export type ProfileFormValues = {
  displayName: string;
  handle: string;
  bio: string;
  city: string;
  country: string;
  birthDate: string;
  sex: Sex;
  weightKg: string;
  heightCm: string;
  isPrivate: boolean;
};

export type ProfileFieldName =
  | 'displayName'
  | 'handle'
  | 'bio'
  | 'city'
  | 'country'
  | 'birthDate'
  | 'sex'
  | 'weightKg'
  | 'heightCm';

export type ProfileFieldErrors = Partial<Record<ProfileFieldName, string>>;

export function profileToFormValues(profile: MeProfile): ProfileFormValues {
  return {
    displayName: profile.displayName,
    handle: profile.handle,
    bio: profile.bio ?? '',
    city: profile.city ?? '',
    country: profile.country ?? '',
    birthDate: profile.birthDate ?? '',
    sex: profile.sex,
    weightKg: profile.weightKg !== null ? String(profile.weightKg) : '',
    heightCm: profile.heightCm !== null ? String(profile.heightCm) : '',
    isPrivate: profile.isPrivate,
  };
}

function isValidAdultBirthDate(isoDate: string, todayUtc: Date): 'ok' | 'format' | 'underage' {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) {
    return 'format';
  }

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);

  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return 'format';
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return 'format';
  }

  // Match C# DateOnly.AddYears(-18): on Feb 29 in a leap year, clamp non-leap cutoff year to Feb 28
  const cutoffYear = todayUtc.getUTCFullYear() - MIN_ADULT_AGE_YEARS;
  const cutoffMonth = todayUtc.getUTCMonth();
  const maxDayInCutoffMonth = new Date(Date.UTC(cutoffYear, cutoffMonth + 1, 0)).getUTCDate();
  const cutoffDay = Math.min(todayUtc.getUTCDate(), maxDayInCutoffMonth);
  const cutoff = new Date(Date.UTC(cutoffYear, cutoffMonth, cutoffDay));
  if (parsed.getTime() > cutoff.getTime()) {
    return 'underage';
  }

  return 'ok';
}

export function validateProfileForm(
  values: ProfileFormValues,
  todayUtc: Date = new Date(),
): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  const trimmedName = values.displayName.trim();
  const normalizedHandle = normalizeHandle(values.handle);
  const trimmedBio = values.bio.trim();
  const trimmedCity = values.city.trim();
  const trimmedCountry = values.country.trim().toUpperCase();
  const trimmedBirthDate = values.birthDate.trim();
  const trimmedWeight = values.weightKg.trim().replace(',', '.');
  const trimmedHeight = values.heightCm.trim();

  if (trimmedName.length === 0) {
    errors.displayName = t('auth.validation.displayNameRequired');
  } else if (trimmedName.length > DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = t('auth.validation.displayNameTooLong');
  }

  if (!HANDLE_PATTERN.test(normalizedHandle)) {
    errors.handle = t('auth.validation.handleInvalid');
  }

  if (trimmedBio.length > BIO_MAX_LENGTH) {
    errors.bio = t('profileEdit.validation.bioTooLong');
  }

  if (trimmedCity.length > CITY_MAX_LENGTH) {
    errors.city = t('profileEdit.validation.cityTooLong');
  }

  if (trimmedCountry.length > 0 && !COUNTRY_ISO2_PATTERN.test(trimmedCountry)) {
    errors.country = t('profileEdit.validation.countryInvalid');
  }

  if (trimmedBirthDate.length > 0) {
    const birthStatus = isValidAdultBirthDate(trimmedBirthDate, todayUtc);
    if (birthStatus === 'format') {
      errors.birthDate = t('profileEdit.validation.birthDateFormat');
    } else if (birthStatus === 'underage') {
      errors.birthDate = t('profileEdit.validation.birthDateUnderage');
    }
  }

  if (trimmedWeight.length > 0) {
    const numericWeight = Number(trimmedWeight);
    if (
      !WEIGHT_DECIMAL_PATTERN.test(trimmedWeight) ||
      Number.isNaN(numericWeight) ||
      numericWeight < WEIGHT_MIN_KG ||
      numericWeight > WEIGHT_MAX_KG
    ) {
      errors.weightKg = t('profileEdit.validation.weightRange');
    }
  }

  if (trimmedHeight.length > 0) {
    const numericHeight = Number.parseInt(trimmedHeight, 10);
    if (
      !INTEGER_PATTERN.test(trimmedHeight) ||
      Number.isNaN(numericHeight) ||
      numericHeight < HEIGHT_MIN_CM ||
      numericHeight > HEIGHT_MAX_CM
    ) {
      errors.heightCm = t('profileEdit.validation.heightRange');
    }
  }

  return errors;
}

function optionalStringOrNull(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Builds an RFC 7396 JSON merge patch (`D-32`): omits unchanged fields and sends explicit `null`
 * when an optional field was cleared by the runner.
 */
export function buildUpdateProfilePatch(
  current: MeProfile,
  values: ProfileFormValues,
): UpdateProfilePayload {
  const patch: UpdateProfilePayload = {};

  const nextName = values.displayName.trim();
  if (nextName !== current.displayName) {
    patch.displayName = nextName;
  }

  const nextHandle = normalizeHandle(values.handle);
  if (nextHandle !== current.handle) {
    patch.handle = nextHandle;
  }

  const nextBio = optionalStringOrNull(values.bio);
  if (nextBio !== (current.bio ?? null)) {
    patch.bio = nextBio;
  }

  const nextCity = optionalStringOrNull(values.city);
  if (nextCity !== (current.city ?? null)) {
    patch.city = nextCity;
  }

  const nextCountryRaw = optionalStringOrNull(values.country);
  const nextCountry = nextCountryRaw ? nextCountryRaw.toUpperCase() : null;
  if (nextCountry !== (current.country ?? null)) {
    patch.country = nextCountry;
  }

  const nextBirthDate = optionalStringOrNull(values.birthDate);
  if (nextBirthDate !== (current.birthDate ?? null)) {
    patch.birthDate = nextBirthDate;
  }

  if (values.sex !== current.sex) {
    patch.sex = values.sex;
  }

  const normalizedWeightText = values.weightKg.trim().replace(',', '.');
  const nextWeight = normalizedWeightText.length > 0 ? Number(normalizedWeightText) : null;
  if (nextWeight !== (current.weightKg ?? null)) {
    patch.weightKg = nextWeight;
  }

  const normalizedHeightText = values.heightCm.trim();
  const nextHeight =
    normalizedHeightText.length > 0 ? Number.parseInt(normalizedHeightText, 10) : null;
  if (nextHeight !== (current.heightCm ?? null)) {
    patch.heightCm = nextHeight;
  }

  if (values.isPrivate !== current.isPrivate) {
    patch.isPrivate = values.isPrivate;
  }

  return patch;
}

export function mapProfileApiError(error: unknown): {
  fieldErrors: ProfileFieldErrors;
  bannerMessage: string | null;
} {
  if (!(error instanceof ApiError)) {
    return { fieldErrors: {}, bannerMessage: getUserErrorMessage(error) };
  }

  if (error.code === 'HANDLE_TAKEN') {
    return { fieldErrors: { handle: error.userMessage }, bannerMessage: null };
  }

  if (error.code === 'VALIDATION_ERROR') {
    const fieldErrors: ProfileFieldErrors = {};
    if (error.fieldErrors.displayName) {
      fieldErrors.displayName = t('auth.validation.displayNameRequired');
    }
    if (error.fieldErrors.handle) {
      fieldErrors.handle = t('auth.validation.handleInvalid');
    }
    if (error.fieldErrors.bio) {
      fieldErrors.bio = t('profileEdit.validation.bioTooLong');
    }
    if (error.fieldErrors.city) {
      fieldErrors.city = t('profileEdit.validation.cityTooLong');
    }
    if (error.fieldErrors.country) {
      fieldErrors.country = t('profileEdit.validation.countryInvalid');
    }
    if (error.fieldErrors.birthDate) {
      fieldErrors.birthDate = t('profileEdit.validation.birthDateUnderage');
    }
    if (error.fieldErrors.weightKg) {
      fieldErrors.weightKg = t('profileEdit.validation.weightRange');
    }
    if (error.fieldErrors.heightCm) {
      fieldErrors.heightCm = t('profileEdit.validation.heightRange');
    }

    const hasField = Object.keys(fieldErrors).length > 0;
    return {
      fieldErrors,
      bannerMessage: hasField ? null : error.userMessage,
    };
  }

  return { fieldErrors: {}, bannerMessage: error.userMessage };
}
