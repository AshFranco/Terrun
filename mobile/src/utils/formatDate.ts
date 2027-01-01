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
