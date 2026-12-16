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

export function formatChallengeMetricValue(metric: ChallengeMetric, value: number): string {
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0;

  switch (metric) {
    case 'distance_m':
      return formatDistanceKm(safeValue);
    case 'activities':
      return t('challenges.metrics.activities', { count: Math.round(safeValue) });
    case 'zones_conquered':
      return t('challenges.metrics.zonesConquered', { count: Math.round(safeValue) });
    case 'zones_owned':
      return t('challenges.metrics.zonesOwned', { count: Math.round(safeValue) });
  }
}

export function computeChallengeRatio(progress: number, goal: number): number {
  if (!Number.isFinite(progress) || !Number.isFinite(goal) || goal <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(1, progress / goal));
}
