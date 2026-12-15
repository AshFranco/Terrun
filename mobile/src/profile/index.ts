export {
  AvatarBadge,
  extractInitials,
  isSafeAvatarUrl,
  type AvatarBadgeProps,
} from './AvatarBadge';
export { PeriodComparisonCard, type PeriodComparisonCardProps } from './PeriodComparisonCard';
export {
  computeLevelProgress,
  formatSignedXp,
  formatXpReasonLabel,
  XpProgressBar,
  type LevelProgressSummary,
  type XpProgressBarProps,
} from './XpProgressBar';
export { pickAndPrepareProfilePhoto, type PickProfilePhotoOutcome } from './photoCompressor';
export {
  BIO_MAX_LENGTH,
  buildUpdateProfilePatch,
  CITY_MAX_LENGTH,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  mapProfileApiError,
  MIN_ADULT_AGE_YEARS,
  PROFILE_PHOTO_JPEG_QUALITY,
  PROFILE_PHOTO_MAX_BYTES,
  PROFILE_PHOTO_TARGET_PX,
  profileToFormValues,
  validateProfileForm,
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  type MeProfile,
  type ProfileFieldErrors,
  type ProfileFieldName,
  type ProfileFormValues,
  type Sex,
  type UpdateProfilePayload,
} from './validation';
