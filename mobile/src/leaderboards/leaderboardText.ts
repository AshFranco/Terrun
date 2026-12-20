import type { LeaderboardMetric, LeaderboardPeriod, LeaderboardScope } from '@/api';
import { t, type TranslationKey } from '@/i18n';
import { formatDistanceKm, formatWholeNumber } from '@/utils';

const SCOPE_KEYS: Record<LeaderboardScope, TranslationKey> = {
  global: 'ranking.scope.global',
  neighborhood: 'ranking.scope.neighborhood',
};

const METRIC_KEYS: Record<LeaderboardMetric, TranslationKey> = {
  zones_owned: 'ranking.metric.zonesOwned',
  zones_conquered: 'ranking.metric.zonesConquered',
  distance_m: 'ranking.metric.distance',
  xp: 'ranking.metric.xp',
};

const PERIOD_KEYS: Record<LeaderboardPeriod, TranslationKey> = {
  week: 'ranking.period.week',
  month: 'ranking.period.month',
  all: 'ranking.period.all',
};

const MONTH_KEYS = [
  'dates.months.jan',
  'dates.months.feb',
  'dates.months.mar',
  'dates.months.apr',
  'dates.months.may',
  'dates.months.jun',
  'dates.months.jul',
  'dates.months.aug',
  'dates.months.sep',
  'dates.months.oct',
  'dates.months.nov',
  'dates.months.dec',
] as const satisfies readonly TranslationKey[];

/** The game calendar is `America/Santo_Domingo` (UTC-4, no daylight saving; LLD §3.3, D-40). */
const GAME_UTC_OFFSET_MS = 4 * 60 * 60 * 1000;

export function formatScopeLabel(scope: LeaderboardScope): string {
  return t(SCOPE_KEYS[scope]);
}

export function formatMetricLabel(metric: LeaderboardMetric): string {
  return t(METRIC_KEYS[metric]);
}

export function formatPeriodLabel(period: LeaderboardPeriod): string {
  return t(PERIOD_KEYS[period]);
}

/**
 * A row value: zones as a count («1 zona», «24 zonas»), distance with the app's distance
 * formatter («412.80 km»), XP as a whole number («12,500 XP»).
 */
export function formatLeaderboardValue(metric: LeaderboardMetric, value: number): string {
  switch (metric) {
    case 'zones_owned':
    case 'zones_conquered': {
      const count = Math.round(value);
      return t(count === 1 ? 'ranking.value.zonesOne' : 'ranking.value.zones', {
        count: formatWholeNumber(count),
      });
    }
    case 'distance_m':
      return formatDistanceKm(value);
    case 'xp':
      return t('ranking.value.xp', { xp: formatWholeNumber(value) });
  }
}

type GameDate = { day: number; month: number; year: number };

function toGameDate(epochMs: number): GameDate {
  const shifted = new Date(epochMs - GAME_UTC_OFFSET_MS);
  return {
    day: shifted.getUTCDate(),
    month: shifted.getUTCMonth(),
    year: shifted.getUTCFullYear(),
  };
}

function monthLabel(month: number): string {
  return t(MONTH_KEYS[month]!);
}

/**
 * The period under the selectors: «14 – 20 dic 2026», «29 nov – 5 dic 2026» or
 * «29 dic 2026 – 4 ene 2027»; «Desde el inicio» when the period is `all` (no dates).
 * `periodEnd` is exclusive (the next Monday or the next day 1), so the last day shown is the one
 * before it, in the game calendar.
 */
export function formatPeriodRange(periodStart: string | null, periodEnd: string | null): string {
  if (periodStart === null || periodEnd === null) {
    return t('ranking.periodAll');
  }
  const startMs = Date.parse(periodStart);
  const endMs = Date.parse(periodEnd);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return t('ranking.periodAll');
  }

  const start = toGameDate(startMs);
  const end = toGameDate(endMs - 1);
  const endText = t('ranking.date', {
    day: end.day,
    month: monthLabel(end.month),
    year: end.year,
  });

  let startText: string;
  if (start.year !== end.year) {
    startText = t('ranking.date', {
      day: start.day,
      month: monthLabel(start.month),
      year: start.year,
    });
  } else if (start.month !== end.month) {
    startText = t('ranking.dateDayMonth', { day: start.day, month: monthLabel(start.month) });
  } else {
    startText = String(start.day);
  }

  return t('ranking.periodRange', { start: startText, end: endText });
}
