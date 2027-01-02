import type { ZoneEvent, ZoneEventRunner } from '@/api';
import { t } from '@/i18n';

/**
 * History block of P-13 (CTZ-54, RF-22): which events are shown and how each one reads. The server
 * decides who won or lost the zone; the app only words it (LLD §3.3).
 */

/** Rows shown after grouping (approved design, 30/12). */
export const ZONE_HISTORY_ROWS = 5;

const ZONE_EVENT_TYPES = ['ownership_gained', 'stolen', 'defended', 'lost_inactivity'] as const;
export type ZoneHistoryType = (typeof ZONE_EVENT_TYPES)[number];
export type ZoneHistoryEvent = ZoneEvent & { type: ZoneHistoryType };

/** The neighborhood crowns share the enum but do not belong to the history of a zone. */
function isZoneHistoryEvent(event: ZoneEvent): event is ZoneHistoryEvent {
  return (ZONE_EVENT_TYPES as readonly string[]).includes(event.type);
}

/**
 * Newest first, like the API. Of several defenses in a row by the same runner only the most recent
 * one stays; its `points` are already the total, so nothing is added up.
 */
export function zoneHistoryRows(events: readonly ZoneEvent[]): ZoneHistoryEvent[] {
  return events
    .filter(isZoneHistoryEvent)
    .filter((event, index, all) => {
      const newer = all[index - 1];
      return !(
        event.type === 'defended' &&
        newer?.type === 'defended' &&
        newer.user?.id === event.user?.id
      );
    })
    .slice(0, ZONE_HISTORY_ROWS);
}

/** `null` when the profile no longer exists: the text says «Un corredor» instead of a handle. */
function runnerName(runner: ZoneEventRunner | null, position: 'start' | 'middle'): string {
  if (runner) {
    return t('zone.history.handle', { handle: runner.handle });
  }
  return position === 'start' ? t('zone.history.someoneStart') : t('zone.history.someone');
}

export function zoneHistoryText(
  event: ZoneHistoryEvent,
  currentUserId: string | undefined,
): string {
  const isMe = (runner: ZoneEventRunner | null) =>
    runner !== null && currentUserId !== undefined && runner.id === currentUserId;
  const { user, previousOwner } = event;

  switch (event.type) {
    case 'stolen':
      if (isMe(previousOwner)) {
        return t('zone.history.stolenFromMe', { actor: runnerName(user, 'start') });
      }
      if (isMe(user)) {
        return t('zone.history.stolenByMe', { previous: runnerName(previousOwner, 'middle') });
      }
      return t('zone.history.stolen', {
        actor: runnerName(user, 'start'),
        previous: runnerName(previousOwner, 'middle'),
      });
    case 'defended':
      return isMe(user)
        ? t('zone.history.defendedByMe')
        : t('zone.history.defended', { actor: runnerName(user, 'start') });
    case 'ownership_gained':
      return isMe(user)
        ? t('zone.history.gainedByMe')
        : t('zone.history.gained', { actor: runnerName(user, 'start') });
    case 'lost_inactivity':
      // The zone has no owner now, so the runner is the previous one. A deleted run also ends here,
      // so the text does not blame inactivity.
      return isMe(previousOwner)
        ? t('zone.history.lostByMe')
        : t('zone.history.lost', { actor: runnerName(previousOwner, 'start') });
  }
}

/** Total of whoever rules the zone after the event; nobody does after losing it. */
export function zoneHistoryPoints(event: ZoneHistoryEvent): string | null {
  return event.type === 'lost_inactivity' ? null : t('zone.top.points', { points: event.points });
}
