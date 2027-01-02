import type { AchievementCategory, AchievementResponse } from '@/api';
import type { IconName } from '@/components';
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

/** The server names the icons of another set; these are ours. */
const ACHIEVEMENT_ICONS: Readonly<Record<string, IconName>> = {
  footsteps: 'run',
  pulse: 'stopwatch',
  repeat: 'refresh',
  flame: 'flame',
  calendar: 'calendar',
  flag: 'flag',
  map: 'map',
  compass: 'map-pin',
  globe: 'world',
  shield: 'target',
  'shield-checkmark': 'circle-check',
  'swap-horizontal': 'swords',
  'trail-sign': 'route',
  'trending-up': 'trending-up',
  star: 'star',
  sunny: 'bolt',
  medal: 'medal',
  ribbon: 'medal',
  diamond: 'sparkles',
  trophy: 'trophy',
};

/** Icon of an achievement; one that this version does not know gets the trophy. */
export function achievementIcon(serverIcon: string): IconName {
  return ACHIEVEMENT_ICONS[serverIcon.replace(/-outline$/, '')] ?? 'trophy';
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
