import type { AchievementCategory, AchievementResponse } from '@/api';
import { t } from '@/i18n';
import { formatDistanceKm } from '@/utils';

export type AchievementFilterCategory = 'all' | AchievementCategory;

export const ACHIEVEMENT_FILTER_CATEGORIES: readonly AchievementFilterCategory[] = [
  'all',
  'distance',
  'territory',
  'consistency',
  'social',
  'special',
];

export function formatAchievementCategoryLabel(category: AchievementFilterCategory): string {
  switch (category) {
    case 'all':
      return t('achievements.categories.all');
    case 'distance':
      return t('achievements.categories.distance');
    case 'territory':
      return t('achievements.categories.territory');
    case 'consistency':
      return t('achievements.categories.consistency');
    case 'social':
      return t('achievements.categories.social');
    case 'special':
      return t('achievements.categories.special');
  }
}

export function computeAchievementRatio(progress: number | null, target: number): number | null {
  if (progress === null || !Number.isFinite(progress) || !Number.isFinite(target) || target <= 0) {
    return null;
  }

  return Math.max(0, Math.min(1, progress / target));
}

export function formatAchievementProgressText(item: AchievementResponse): string | null {
  if (item.progress === null || !Number.isFinite(item.progress) || item.target <= 0) {
    return null;
  }

  if (item.category === 'distance') {
    return `${formatDistanceKm(item.progress)} / ${formatDistanceKm(item.target)}`;
  }

  return `${Math.floor(Math.max(0, item.progress))} / ${Math.round(item.target)}`;
}
