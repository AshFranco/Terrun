import type { CreateShoeRequest, Shoe } from '@/api';
import { t } from '@/i18n';

// Same limits as the API (LLD §3.3, CTZ-75)
export const SHOE_BRAND_MAX_LENGTH = 40;
export const SHOE_MODEL_MAX_LENGTH = 60;
export const SHOE_NICKNAME_MAX_LENGTH = 40;
const MAX_INITIAL_KM = 5000;
const MIN_RETIREMENT_KM = 100;
const MAX_RETIREMENT_KM = 5000;
const DEFAULT_RETIREMENT_KM = 700;
const METERS_PER_KM = 1000;
const WHOLE_NUMBER = /^\d+$/;

export type ShoeFormValues = {
  brand: string;
  model: string;
  nickname: string;
  initialKm: string;
  retirementKm: string;
};

export type ShoeFormErrors = Partial<Record<keyof ShoeFormValues, string>>;

export function shoeToFormValues(shoe?: Shoe): ShoeFormValues {
  return {
    brand: shoe?.brand ?? '',
    model: shoe?.model ?? '',
    nickname: shoe?.nickname ?? '',
    initialKm: String(Math.round((shoe?.initialDistanceM ?? 0) / METERS_PER_KM)),
    retirementKm: String(shoe?.retirementKm ?? DEFAULT_RETIREMENT_KM),
  };
}

function kmError(text: string, min: number, max: number): string | undefined {
  const value = Number(text.trim());
  return WHOLE_NUMBER.test(text.trim()) && value >= min && value <= max
    ? undefined
    : t('shoes.form.kmError', { min, max });
}

export function validateShoeForm(values: ShoeFormValues): ShoeFormErrors {
  const errors: ShoeFormErrors = {};
  if (values.brand.trim().length === 0) {
    errors.brand = t('shoes.form.brandError');
  }

  if (values.model.trim().length === 0) {
    errors.model = t('shoes.form.modelError');
  }

  const initialKm = kmError(values.initialKm, 0, MAX_INITIAL_KM);
  if (initialKm) {
    errors.initialKm = initialKm;
  }

  const retirementKm = kmError(values.retirementKm, MIN_RETIREMENT_KM, MAX_RETIREMENT_KM);
  if (retirementKm) {
    errors.retirementKm = retirementKm;
  }

  return errors;
}

/**
 * The initial distance is edited in whole km: when it did not change, the exact meters are kept so
 * that saving another field never rounds them.
 */
export function formToShoeRequest(
  values: ShoeFormValues,
  shoe?: Shoe,
): Omit<CreateShoeRequest, 'isDefault'> {
  const isSameInitial = shoe && values.initialKm.trim() === shoeToFormValues(shoe).initialKm;
  return {
    brand: values.brand.trim(),
    model: values.model.trim(),
    nickname: values.nickname.trim() || null,
    initialDistanceM: isSameInitial
      ? shoe.initialDistanceM
      : Number(values.initialKm.trim()) * METERS_PER_KM,
    retirementKm: Number(values.retirementKm.trim()),
  };
}
