import { t, type TranslationKey } from '@/i18n';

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

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** Formats a date without time (`1999-05-10`) as `10 may 1999`. It never changes with the time zone. */
export function formatCalendarDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const monthKey = MONTH_KEYS[(month ?? 0) - 1];
  if (!year || !monthKey || !day) {
    return t('activities.noValue');
  }
  return t('dates.date', { day, month: t(monthKey), year });
}

/** Day and month of an instant, for names that do not need the year: `30 dic`. */
export function formatDayMonth(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  return Number.isNaN(date.getTime())
    ? t('activities.noValue')
    : t('dates.dayMonth', { day: date.getDate(), month: t(MONTH_KEYS[date.getMonth()]!) });
}

/**
 * Instant as people say it: `Hoy, 06:42`, `Ayer, 18:20`, `30 dic, 09:00`, or with the year when it
 * is another one.
 */
export function formatRecentDateTime(isoDateTime: string, now: Date = new Date()): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) {
    return t('activities.noValue');
  }
  const time = { hour: padTwoDigits(date.getHours()), minute: padTwoDigits(date.getMinutes()) };
  const isDaysAgo = (days: number) =>
    date.toDateString() ===
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toDateString();
  if (isDaysAgo(0)) {
    return t('dates.today', time);
  }
  if (isDaysAgo(1)) {
    return t('dates.yesterday', time);
  }
  if (date.getFullYear() !== now.getFullYear()) {
    return formatActivityDateTime(isoDateTime);
  }
  return t('dates.dayTime', {
    ...time,
    day: date.getDate(),
    month: t(MONTH_KEYS[date.getMonth()]!),
  });
}

/**
 * Formats an ISO 8601 instant (UTC) as the runner's local date and time (`18 dic 2026 · 06:30`).
 * Presentation only: the API keeps sending UTC (`04-ESTANDARES-DESARROLLO.md` §2.4 and §3.2).
 */
export function formatActivityDateTime(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) {
    return t('activities.noValue');
  }

  return t('dates.dateTime', {
    day: date.getDate(),
    month: t(MONTH_KEYS[date.getMonth()]!),
    year: date.getFullYear(),
    hour: padTwoDigits(date.getHours()),
    minute: padTwoDigits(date.getMinutes()),
  });
}
