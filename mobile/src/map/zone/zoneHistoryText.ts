import type { ZoneEvent } from '@/api';
import { t } from '@/i18n';

/** Rows of the history block (P-13 design, CTZ-54). */
export const ZONE_HISTORY_ROWS = 5;

export type OwnershipEventType = 'ownership_gained' | 'stolen' | 'defended' | 'lost_inactivity';
export type OwnershipEvent = ZoneEvent & { type: OwnershipEventType };

type Runner = ZoneEvent['user'];

const OWNERSHIP_TYPES: readonly string[] = [
  'ownership_gained',
  'stolen',
  'defended',
  'lost_inactivity',
] satisfies OwnershipEventType[];

/** Crowns belong to the neighborhood, not to the zone: the endpoint does not send them (LLD §3.3). */
function isOwnershipEvent(event: ZoneEvent): event is OwnershipEvent {
  return OWNERSHIP_TYPES.includes(event.type);
}

/**
 * The rows to show, newest first: only the latest of several defenses in a row by the same runner.
 * Defenses whose runner no longer exists are kept, since they could be from different people.
 */
export function visibleZoneEvents(events: readonly ZoneEvent[]): OwnershipEvent[] {
  const rows: OwnershipEvent[] = [];
  for (const event of events.filter(isOwnershipEvent)) {
    const newer = rows[rows.length - 1];
    const repeatsDefense =
      event.type === 'defended' &&
      newer?.type === 'defended' &&
      event.user !== null &&
      newer.user?.id === event.user.id;
    if (!repeatsDefense) {
      rows.push(event);
    }
  }
  return rows.slice(0, ZONE_HISTORY_ROWS);
}

function runnerName(runner: Runner): string {
  return runner ? t('zone.history.handle', { handle: runner.handle }) : t('zone.history.someone');
}

function runnerNameInSentence(runner: Runner): string {
  return runner
    ? t('zone.history.handle', { handle: runner.handle })
    : t('zone.history.someoneInSentence');
}

/** Text of a row, written from the point of view of the current runner. */
export function zoneEventText(event: OwnershipEvent, currentUserId: string | undefined): string {
  const isMe = (runner: Runner) => runner !== null && runner.id === currentUserId;
  const runner = runnerName(event.user);

  switch (event.type) {
    case 'stolen':
      if (isMe(event.user)) {
        return t('zone.history.stolenByMe', {
          previous: runnerNameInSentence(event.previousOwner),
        });
      }
      return isMe(event.previousOwner)
        ? t('zone.history.stolenFromMe', { runner })
        : t('zone.history.stolenByOther', {
            runner,
            previous: runnerNameInSentence(event.previousOwner),
          });
    case 'defended':
      return isMe(event.user)
        ? t('zone.history.defendedByMe')
        : t('zone.history.defendedByOther', { runner });
    case 'ownership_gained':
      return isMe(event.user)
        ? t('zone.history.gainedByMe')
        : t('zone.history.gainedByOther', { runner });
    case 'lost_inactivity':
      // Also recorded when the owner deletes a run, so the text never says why (LLD §3.3).
      return isMe(event.previousOwner)
        ? t('zone.history.lostByMe')
        : t('zone.history.lostByOther', { runner: runnerName(event.previousOwner) });
  }
}

/** Points of whoever owns the zone after the event; nobody owns it after a loss. */
export function zoneEventPoints(event: OwnershipEvent): string | null {
  return event.type === 'lost_inactivity' ? null : t('zone.top.points', { points: event.points });
}
