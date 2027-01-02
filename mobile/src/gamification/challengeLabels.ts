import type { ChallengeMetric, ChallengeStatus } from '@/api';
import type { IconName } from '@/components';
import { t } from '@/i18n';
import { formatDistanceKm } from '@/utils';

export const CHALLENGE_STATUS_TABS: readonly ChallengeStatus[] = ['active', 'upcoming', 'finished'];

export function formatChallengeStatusLabel(status: ChallengeStatus): string {
  switch (status) {
    case 'active':
      return t('challenges.statuses.active');
    case 'upcoming':
      return t('challenges.statuses.upcoming');
    case 'finished':
      return t('challenges.statuses.finished');
  }
}

export function formatChallengeParticipants(count: number): string {
  const safeCount = Number.isFinite(count) && count > 0 ? Math.round(count) : 0;
  return safeCount === 1
    ? t('challenges.participantsLineOne')
    : t('challenges.participantsLine', { count: safeCount });
}

export function formatChallengeMetricValue(metric: ChallengeMetric, value: number): string {
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0;
  const rounded = Math.round(safeValue);

  switch (metric) {
    case 'distance_m':
      return formatDistanceKm(safeValue);
    case 'activities':
      return rounded === 1
        ? t('challenges.metrics.activitiesOne')
        : t('challenges.metrics.activities', { count: rounded });
    case 'zones_conquered':
      return rounded === 1
        ? t('challenges.metrics.zonesConqueredOne')
        : t('challenges.metrics.zonesConquered', { count: rounded });
    case 'zones_owned':
      return rounded === 1
        ? t('challenges.metrics.zonesOwnedOne')
        : t('challenges.metrics.zonesOwned', { count: rounded });
  }
}

const METRIC_ICONS: Record<ChallengeMetric, IconName> = {
  distance_m: 'route',
  activities: 'run',
  zones_conquered: 'map',
  zones_owned: 'hexagon',
};

export function challengeMetricIcon(metric: ChallengeMetric): IconName {
  return METRIC_ICONS[metric] ?? 'target';
}

/** `2 de 4 carreras`, `12.5 de 25.0 km`: the unit goes once, with the goal. */
export function formatChallengeProgress(
  metric: ChallengeMetric,
  progress: number,
  goal: number,
): string {
  const [amount = ''] = formatChallengeMetricValue(metric, progress).split(' ');
  return t('challenges.progressLine', {
    progress: amount,
    goal: formatChallengeMetricValue(metric, goal),
  });
}

export function computeChallengeRatio(progress: number, goal: number): number {
  if (!Number.isFinite(progress) || !Number.isFinite(goal) || goal <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(1, progress / goal));
}
