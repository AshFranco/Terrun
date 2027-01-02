import {
  isValidActivityId,
  type FeedActivity,
  type FeedItem,
  type FeedItemKind,
  type NotificationResponse,
  type NotificationType,
} from '@/api';
import type { IconName } from '@/components';
import { t } from '@/i18n';

const H3_INDEX_PATTERN = /^[0-9a-f]{15}$/i;

/** H3 resolution-9 indexes are 15 lowercase hex chars (`LLD §3.3`). */
export function isValidH3Index(value: unknown): value is string {
  return typeof value === 'string' && H3_INDEX_PATTERN.test(value);
}

export function formatFeedKindBadge(kind: FeedItemKind): string {
  switch (kind) {
    case 'activity':
      return t('feed.kinds.activity');
    case 'conquest':
      return t('feed.kinds.conquest');
    case 'ownership_gained':
      return t('feed.kinds.ownershipGained');
    case 'zone_stolen':
      return t('feed.kinds.zoneStolen');
    case 'achievement':
      return t('feed.kinds.achievement');
    case 'ruler_gained':
      return t('feed.kinds.rulerGained');
  }
}

const FEED_KIND_ICONS: Record<FeedItemKind, IconName> = {
  activity: 'run',
  conquest: 'flag',
  ownership_gained: 'clock',
  zone_stolen: 'swords',
  achievement: 'trophy',
  ruler_gained: 'crown',
};

export function feedKindIcon(kind: FeedItemKind): IconName {
  return FEED_KIND_ICONS[kind];
}

export function formatFeedHeadline(item: FeedItem): string {
  const handle = `@${item.runner.handle}`;

  switch (item.kind) {
    case 'activity':
      return t('feed.headlines.activity', { handle });
    case 'conquest':
      return t('feed.headlines.conquest', { handle });
    case 'ownership_gained':
      return t('feed.headlines.ownershipGained', { handle });
    case 'zone_stolen':
      return item.previousOwner
        ? t('feed.headlines.zoneStolenFrom', {
            handle,
            previousOwner: `@${item.previousOwner.handle}`,
          })
        : t('feed.headlines.zoneStolen', { handle });
    case 'achievement':
      return t('feed.headlines.achievement', {
        handle,
        name: item.achievement?.name ?? t('feed.kinds.achievement'),
      });
    case 'ruler_gained':
      return item.neighborhood
        ? t('feed.headlines.rulerGainedIn', { handle, neighborhood: item.neighborhood.name })
        : t('feed.headlines.rulerGained', { handle });
  }
}

export function formatFeedRoutePrivacy(activity: FeedActivity): string {
  const { geometry, properties } = activity.route;
  const trimMeters = Math.max(0, Math.round(properties.trimM));

  if (properties.isTrimmed) {
    if (!geometry || geometry.coordinates.length === 0) {
      return t('feed.route.hiddenByPrivacy', { meters: trimMeters });
    }
    return t('feed.route.trimmedForPrivacy', {
      meters: trimMeters,
      points: geometry.coordinates.length,
    });
  }

  if (!geometry || geometry.coordinates.length === 0) {
    return t('feed.route.unavailable');
  }

  return t('feed.route.fullOwnerRoute', { points: geometry.coordinates.length });
}

export function formatNotificationTypeLabel(type: NotificationType): string {
  switch (type) {
    case 'zone_stolen':
      return t('notifications.types.zoneStolen');
    case 'zone_owned':
      return t('notifications.types.zoneOwned');
    case 'neighborhood_ruler_gained':
      return t('notifications.types.neighborhoodRulerGained');
    case 'neighborhood_ruler_lost':
      return t('notifications.types.neighborhoodRulerLost');
    case 'kudos':
      return t('notifications.types.kudos');
    case 'comment':
      return t('notifications.types.comment');
    case 'new_follower':
      return t('notifications.types.newFollower');
    case 'follow_request':
      return t('notifications.types.followRequest');
    case 'achievement':
      return t('notifications.types.achievement');
    case 'challenge_completed':
      return t('notifications.types.challengeCompleted');
    case 'challenge_new':
      return t('notifications.types.challengeNew');
    case 'club':
      return t('notifications.types.club');
    case 'system':
      return t('notifications.types.system');
  }
}

const NOTIFICATION_ICONS: Record<NotificationType, IconName> = {
  zone_stolen: 'swords',
  zone_owned: 'clock',
  neighborhood_ruler_gained: 'crown',
  neighborhood_ruler_lost: 'crown',
  kudos: 'sparkles',
  comment: 'news',
  new_follower: 'users',
  follow_request: 'users',
  achievement: 'trophy',
  challenge_completed: 'circle-check',
  challenge_new: 'target',
  club: 'users',
  system: 'bell',
};

/** A type that this version of the app does not know gets the bell. */
export function notificationTypeIcon(type: NotificationType): IconName {
  return NOTIFICATION_ICONS[type] ?? 'bell';
}

export type NotificationNavigationTarget =
  | { kind: 'activity'; pathname: `/activity/${string}` }
  | { kind: 'zone'; pathname: `/zone/${string}`; h3: string }
  | null;

/**
 * Resolves a validated internal destination from `notification.data` (`LLD §3.3`, `CTZ-62`).
 * Untrusted strings from `data` are never passed raw to the router.
 * Zone notifications target `/zone/{h3}` (`P-13`, `CTZ-44`).
 */
export function resolveNotificationTarget(
  notification: NotificationResponse,
): NotificationNavigationTarget {
  const activityId = notification.data.activityId;
  if (isValidActivityId(activityId)) {
    return { kind: 'activity', pathname: `/activity/${activityId}` };
  }

  const h3 = notification.data.h3;
  if (isValidH3Index(h3)) {
    const normalizedH3 = h3.toLowerCase();
    return { kind: 'zone', pathname: `/zone/${normalizedH3}`, h3: normalizedH3 };
  }

  return null;
}
