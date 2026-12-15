import type { ActivityListItem, ActivityStatus, ActivityType, ActivityVisibility } from '@/api';
import { t } from '@/i18n';
import { formatActivityDateTime } from '@/utils';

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
    date: formatActivityDateTime(activity.startedAt),
  });
}
