import type { ZoneDetail, ZoneStatus } from '@/api';
import { t, type TranslationKey } from '@/i18n';

import { SUB_CELLS_PER_ZONE } from './zoneGeometry';

/**
 * Texts of P-13 (CTZ-44) chosen from the zone the API returns. The screen only shows what the
 * server decided (guía §8.5): it never computes conquest or ownership itself. The conquest
 * threshold always comes from `myProgress.conquestThreshold`; only the 7 cells are structural.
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

type ProgressFields = Pick<ZoneDetail, 'status' | 'myProgress' | 'conqueredAt'>;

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

/**
 * The runner already has the cells the API asks for, but the server has not recorded the conquest
 * yet (the run is still being processed). The screen says so instead of "Te faltan 0 celdas".
 */
export function isConquestPending(zone: ProgressFields): boolean {
  const { visitedCells, conquestThreshold } = zone.myProgress;
  return (
    (zone.status === 'free' || zone.status === 'in_progress') &&
    zone.conqueredAt === null &&
    visitedCells >= conquestThreshold
  );
}

/**
 * The "Conquistada" badge (manual p. 24): the runner reached the API's threshold or the server
 * recorded a conquest. In `conquered` the title already says it, and while the conquest is still
 * pending the server has not confirmed it, so the badge is not shown in either case.
 */
export function showsConqueredBadge(zone: ProgressFields): boolean {
  if (zone.status === 'conquered' || isConquestPending(zone)) {
    return false;
  }
  return (
    zone.conqueredAt !== null || zone.myProgress.visitedCells >= zone.myProgress.conquestThreshold
  );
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

/** Title of the screen: a pending conquest still reads "En progreso" (design, P-13). */
export function zoneTitle(
  zone: Pick<ZoneDetail, 'status' | 'owner' | 'myProgress' | 'conqueredAt'>,
): string {
  return isConquestPending(zone) ? t('zone.status.inProgress') : zoneStatusLabel(zone);
}

/** "3 de 7 celdas". The 7 is structural (H3 has 7 children); the threshold comes from the API. */
export function zoneProgressText(zone: Pick<ZoneDetail, 'myProgress'>): string {
  return t('zone.progress', { visited: zone.myProgress.visitedCells, total: SUB_CELLS_PER_ZONE });
}

/**
 * The approved `zone.progress` text split around the visited count, so the P-13 card can show the
 * number large without changing the text: "3 de 7 celdas" → { before: '', count: '3',
 * after: ' de 7 celdas' }. Joined, the three parts are exactly `zoneProgressText`.
 */
export function zoneProgressParts(zone: Pick<ZoneDetail, 'myProgress'>): {
  before: string;
  count: string;
  after: string;
} {
  const marker = '{{visited}}';
  // `t` keeps a placeholder it gets no value for, so the template still holds the marker.
  const template = t('zone.progress', { total: SUB_CELLS_PER_ZONE });
  const at = template.indexOf(marker);
  const count = String(zone.myProgress.visitedCells);
  if (at < 0) {
    return { before: zoneProgressText(zone), count: '', after: '' };
  }
  return {
    before: template.slice(0, at),
    count,
    after: template.slice(at + marker.length),
  };
}

/** "Llevas · 3 de 7 celdas"; with no cell visited yet, only "0 de 7 celdas". */
export function zoneSubtitle(zone: Pick<ZoneDetail, 'myProgress'>): string {
  const progress = zoneProgressText(zone);
  return zone.myProgress.visitedCells === 0
    ? progress
    : t('zone.subtitle', { owner: t('zone.owner.you'), progress });
}

/** "Te faltan 2 celdas…", or nothing when the runner needs no more cells. */
function remainingText(zone: ProgressFields): string | null {
  const missing = zone.myProgress.conquestThreshold - zone.myProgress.visitedCells;
  if (missing <= 0) {
    return null;
  }
  return missing === 1 ? t('zone.remainingOne') : t('zone.remaining', { count: missing });
}

/**
 * The message under the title, by state (P-13 «Estados», texts approved by Diana on 10/12).
 * The server's status order decides which one applies (LLD §3.3, D-43).
 */
export function zoneMessage(
  zone: Pick<ZoneDetail, 'status' | 'owner' | 'pointsExpireOn' | 'myProgress' | 'conqueredAt'>,
): string {
  if (isConquestPending(zone)) {
    return t('zone.pendingConquest');
  }
  const points = zone.owner?.points ?? 0;
  const parts: (string | null)[] = [];
  switch (zone.status) {
    case 'free':
      parts.push(
        t('zone.freeHint', {
          threshold: zone.myProgress.conquestThreshold,
          total: SUB_CELLS_PER_ZONE,
        }),
        t('zone.state.noOwner'),
      );
      break;
    case 'in_progress':
      parts.push(remainingText(zone), t('zone.state.noOwner'));
      break;
    case 'conquered':
      parts.push(
        zone.conqueredAt ? t('zone.conqueredOn', { date: formatZoneDate(zone.conqueredAt) }) : null,
        t('zone.state.conqueredNoOwner'),
      );
      break;
    case 'owned_by_me':
      parts.push(
        zone.pointsExpireOn
          ? t('zone.state.mine', { points, date: formatZoneDate(zone.pointsExpireOn) })
          : t('zone.state.minePointsOnly', { points }),
      );
      break;
    case 'owned_by_other':
      parts.push(
        t('zone.state.other', { handle: zone.owner?.handle ?? '', points }),
        zone.conqueredAt === null && zone.myProgress.visitedCells > 0 ? remainingText(zone) : null,
      );
      break;
  }
  return parts.filter((part): part is string => part !== null).join(' ');
}

/** "12 personas la han conquistado", or nothing when nobody has. */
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

/** Screen-reader description of the 7-cell component: "3 de 7 celdas visitadas. Estado: …". */
export function zoneDrawingDescription(
  zone: Pick<ZoneDetail, 'status' | 'owner' | 'myProgress' | 'conqueredAt'>,
): string {
  return t('zone.drawing', {
    visited: zone.myProgress.visitedCells,
    total: SUB_CELLS_PER_ZONE,
    status: zoneTitle(zone),
  });
}
