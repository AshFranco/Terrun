import type { ZoneDetail, ZoneStatus } from '@/api';
import { t, type TranslationKey } from '@/i18n';

import { SUB_CELLS_PER_ZONE } from './zoneGeometry';

/**
 * Texts of P-13 (CTZ-44) chosen from the zone the API returns. The screen only shows what the
 * server decided (guía §8.5): it never computes conquest or ownership itself.
 */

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

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * `"2026-12-19"` (a calendar day, like `pointsExpireOn`) is shown as that same day; an ISO instant
 * (like `conqueredAt`) as the runner's local day. Parsing a date-only string with `new Date` would
 * read it as UTC midnight and show the previous day in Santo Domingo (UTC−4).
 */
export function formatZoneDate(value: string): string {
  const dateOnly = DATE_ONLY.exec(value);
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    return t('zone.date', {
      day: Number(day),
      month: t(MONTH_KEYS[Number(month) - 1] ?? 'dates.months.jan'),
      year: Number(year),
    });
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return t('zone.date', {
    day: date.getDate(),
    month: t(MONTH_KEYS[date.getMonth()] ?? 'dates.months.jan'),
    year: date.getFullYear(),
  });
}

export function zoneStatusLabel(zone: Pick<ZoneDetail, 'status' | 'owner'>): string {
  const labels: Record<ZoneStatus, () => string> = {
    free: () => t('zone.status.free'),
    in_progress: () => t('zone.status.inProgress'),
    conquered: () => t('zone.status.conquered'),
    owned_by_me: () => t('zone.status.ownedByMe'),
    owned_by_other: () => t('zone.status.ownedByOther', { handle: zone.owner?.handle ?? '' }),
  };
  return labels[zone.status]();
}

/** "3 de 7 sub-celdas". The 7 is structural (H3 has 7 children); the threshold comes from the API. */
export function zoneProgressText(zone: Pick<ZoneDetail, 'myProgress'>): string {
  return t('zone.progress', { visited: zone.myProgress.visitedCells, total: SUB_CELLS_PER_ZONE });
}

/** What the runner needs to do next, or when they conquered it. */
export function zoneProgressHint(zone: Pick<ZoneDetail, 'myProgress' | 'conqueredAt'>): string {
  if (zone.conqueredAt) {
    return t('zone.conqueredOn', { date: formatZoneDate(zone.conqueredAt) });
  }
  const { visitedCells, conquestThreshold } = zone.myProgress;
  const missing = conquestThreshold - visitedCells;
  if (visitedCells === 0 || missing <= 0) {
    return t('zone.freeHint', { threshold: conquestThreshold, total: SUB_CELLS_PER_ZONE });
  }
  return missing === 1 ? t('zone.remainingOne') : t('zone.remaining', { count: missing });
}

/** Who owns the zone, following the server's status order (LLD §3.3, D-43). */
export function zoneStateMessage(
  zone: Pick<ZoneDetail, 'status' | 'owner' | 'pointsExpireOn'>,
): string {
  switch (zone.status) {
    case 'owned_by_me':
      return zone.pointsExpireOn
        ? t('zone.state.mine', {
            points: zone.owner?.points ?? 0,
            date: formatZoneDate(zone.pointsExpireOn),
          })
        : t('zone.state.minePointsOnly', { points: zone.owner?.points ?? 0 });
    case 'owned_by_other':
      return t('zone.state.other', {
        handle: zone.owner?.handle ?? '',
        points: zone.owner?.points ?? 0,
      });
    case 'conquered':
      return t('zone.state.conqueredNoOwner');
    case 'in_progress':
    case 'free':
      return t('zone.state.noOwner');
  }
}

/** "12 corredores la han conquistado", or nothing when nobody has. */
export function zoneConquerorsText(zone: Pick<ZoneDetail, 'totalConquerors'>): string | null {
  if (zone.totalConquerors <= 0) {
    return null;
  }
  return zone.totalConquerors === 1
    ? t('zone.conquerorsOne')
    : t('zone.conquerors', { count: zone.totalConquerors });
}

/** Title of the top 5: the ownership window comes from `/settings/public`, never hard-coded. */
export function zoneTopTitle(ownershipWindowDays: number | undefined): string {
  return ownershipWindowDays === undefined
    ? t('zone.top.titleNoWindow')
    : t('zone.top.title', { days: ownershipWindowDays });
}

export function zoneTopEmptyText(ownershipWindowDays: number | undefined): string {
  return ownershipWindowDays === undefined
    ? t('zone.top.emptyNoWindow')
    : t('zone.top.empty', { days: ownershipWindowDays });
}

export function zoneDrawingDescription(
  zone: Pick<ZoneDetail, 'status' | 'owner' | 'myProgress'>,
): string {
  return t('zone.drawing', {
    visited: zone.myProgress.visitedCells,
    total: SUB_CELLS_PER_ZONE,
    status: zoneStatusLabel(zone),
  });
}
