import { t, type TranslationKey } from '@/i18n';

import type { MeProfile } from './validation';

/**
 * What a complete profile has. The sex is not here: «Prefiero no decir» is an answer as good as
 * any other.
 */
const ITEMS = [
  ['photoUrl', 'profileEdit.completion.photo'],
  ['bio', 'profileEdit.completion.bio'],
  ['city', 'profileEdit.completion.city'],
  ['country', 'profileEdit.completion.country'],
  ['birthDate', 'profileEdit.completion.birthDate'],
  ['weightKg', 'profileEdit.completion.weight'],
  ['heightCm', 'profileEdit.completion.height'],
] as const satisfies readonly (readonly [keyof MeProfile, TranslationKey])[];

export const COMPLETION_TOTAL = ITEMS.length;

/** How many of the seven optional data the runner has, and a sentence with the missing ones. */
export function getProfileCompletion(profile: MeProfile): { done: number; summary: string } {
  const missing = ITEMS.filter(([field]) => !profile[field]).map(([, key]) => t(key));
  const done = COMPLETION_TOTAL - missing.length;
  const last = missing[missing.length - 1];
  if (!last) {
    return { done, summary: t('profileEdit.completion.full') };
  }
  if (missing.length === 1) {
    return { done, summary: t('profileEdit.completion.missingOne', { item: last }) };
  }
  return {
    done,
    summary: t('profileEdit.completion.missingMany', {
      items: missing.slice(0, -1).join(', '),
      last,
    }),
  };
}
