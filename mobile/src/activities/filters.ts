import type { ActivityHistoryFilters, ActivityType } from '@/api';
import { t } from '@/i18n';

/** The game calendar is `America/Santo_Domingo` (UTC-4, no daylight saving; LLD §6 and §3.3). */
const GAME_UTC_OFFSET_HOURS = 4;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export type HistoryFilterInput = {
  type: ActivityType | null;
  fromText: string;
  toText: string;
};

export type HistoryFilterErrors = {
  from?: string;
  to?: string;
};

export type BuiltHistoryFilters = {
  filters: ActivityHistoryFilters;
  errors: HistoryFilterErrors;
};

type DateParts = { year: number; month: number; day: number };

function parseDateText(text: string): DateParts | null {
  const match = DATE_PATTERN.exec(text);
  if (!match) {
    return null;
  }

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const probe = new Date(Date.UTC(year, month - 1, day));
  const isRealDate =
    year >= 1900 &&
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day;

  return isRealDate ? { year, month, day } : null;
}

/** Midnight of the game calendar day, expressed in UTC. `dayOffset = 1` gives the next midnight. */
function gameMidnightIso({ year, month, day }: DateParts, dayOffset: number): string {
  return new Date(Date.UTC(year, month - 1, day + dayOffset, GAME_UTC_OFFSET_HOURS)).toISOString();
}

/**
 * Turns the typed filters into the query of `GET /me/activities` (LLD §3.3): `from` is inclusive and
 * `to` is exclusive, so the last typed day is included by sending the midnight after it.
 */
export function buildHistoryFilters(input: HistoryFilterInput): BuiltHistoryFilters {
  const errors: HistoryFilterErrors = {};
  const filters: ActivityHistoryFilters = {};

  if (input.type) {
    filters.type = input.type;
  }

  const fromText = input.fromText.trim();
  const toText = input.toText.trim();
  const from = fromText.length > 0 ? parseDateText(fromText) : null;
  const to = toText.length > 0 ? parseDateText(toText) : null;

  if (fromText.length > 0 && !from) {
    errors.from = t('activities.filters.dateFormatError');
  }
  if (toText.length > 0 && !to) {
    errors.to = t('activities.filters.dateFormatError');
  }

  if (from && to && fromText > toText) {
    errors.to = t('activities.filters.dateRangeError');
  }

  if (Object.keys(errors).length > 0) {
    return { filters: {}, errors };
  }

  if (from) {
    filters.from = gameMidnightIso(from, 0);
  }
  if (to) {
    filters.to = gameMidnightIso(to, 1);
  }

  return { filters, errors };
}
