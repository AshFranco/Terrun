import type {
  ActivityRoute,
  ActivityListItem,
  ActivityStatus,
  ActivityType,
  ActivityVisibility,
} from '@/api';
import { t } from '@/i18n';
import { formatDayMonth } from '@/utils';

export function activityTypeLabel(type: ActivityType): string {
  return t(`activities.types.${type}`);
}

export function activityVisibilityLabel(visibility: ActivityVisibility): string {
  return t(`activities.visibility.${visibility}`);
}

export function activityStatusLabel(status: ActivityStatus): string {
  return t(`activities.status.${status}`);
}

/** `statusReason` is open text in the contract, so unknown values fall back to a generic message. */
export function activityStatusReasonMessage(reason: string | null): string {
  switch (reason) {
    case 'anticheat':
      return t('activities.statusReason.anticheat');
    case 'too_short':
      return t('activities.statusReason.too_short');
    case 'processing_failed':
      return t('activities.statusReason.processing_failed');
    default:
      return t('activities.statusReason.unknown');
  }
}

export function activityDisplayTitle(
  activity: Pick<ActivityListItem, 'title' | 'type' | 'startedAt'>,
): string {
  const title = activity.title?.trim();
  if (title) {
    return title;
  }

  return t('activities.untitled', {
    type: activityTypeLabel(activity.type),
    date: formatDayMonth(activity.startedAt),
  });
}

/** Why the top of an activity has no map: it is loading, it failed, it is hidden or there is none. */
export function routeEmptyText(
  query: { data: ActivityRoute | undefined; isPending: boolean; isError: boolean },
  isProcessed: boolean,
): string {
  if (isProcessed && query.isPending) {
    return t('activities.detail.routeLoading');
  }
  if (query.isError) {
    return t('activities.detail.routeLoadError');
  }
  return query.data?.properties.isTrimmed
    ? t('activities.detail.routeHidden')
    : t('activities.detail.routeUnavailable');
}
