import type { ChallengeMetric, ChallengeStatus } from '@/api';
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

export function computeChallengeRatio(progress: number, goal: number): number {
  if (!Number.isFinite(progress) || !Number.isFinite(goal) || goal <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(1, progress / goal));
}
