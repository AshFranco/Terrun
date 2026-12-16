import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { AchievementResponse } from '@/api';
import { Card } from '@/components';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime } from '@/utils';

import {
  computeAchievementRatio,
  formatAchievementCategoryLabel,
  formatAchievementProgressText,
} from './achievementLabels';

export type AchievementCardProps = {
  achievement: AchievementResponse;
};

export function AchievementCard({ achievement }: AchievementCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const ratio = computeAchievementRatio(achievement.progress, achievement.target);
  const progressText = formatAchievementProgressText(achievement);

  return (
    <Card
      style={[styles.card, achievement.isEarned ? styles.earnedCard : undefined]}
      testID={`achievement-card-${achievement.code}`}
    >
      <View style={styles.topRow}>
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryText}>
            {formatAchievementCategoryLabel(achievement.category)}
          </Text>
        </View>
        <View style={achievement.isEarned ? styles.earnedBadge : styles.xpBadge}>
          <Text style={achievement.isEarned ? styles.earnedBadgeText : styles.xpBadgeText}>
            {t('achievements.xpBadge', { xp: achievement.xp })}
          </Text>
        </View>
      </View>

      <Text style={styles.titleText}>{achievement.name}</Text>
      <Text style={styles.descriptionText}>{achievement.description}</Text>

      {achievement.isEarned ? (
        <Text style={styles.statusEarnedText} testID={`achievement-earned-${achievement.code}`}>
          {achievement.earnedAt
            ? t('achievements.earnedOn', { date: formatActivityDateTime(achievement.earnedAt) })
            : t('achievements.earnedStatus')}
        </Text>
      ) : ratio !== null && progressText !== null ? (
        <View style={styles.progressSection}>
          <View
            style={styles.track}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
          >
            <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
          </View>
          <Text style={styles.progressText}>{progressText}</Text>
        </View>
      ) : (
        <Text style={styles.pendingText}>{t('achievements.pendingStatus')}</Text>
      )}
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    earnedCard: {
      borderColor: colors.brand.primary,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    categoryBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    categoryText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    xpBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    xpBadgeText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    earnedBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    earnedBadgeText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.brand.onPrimary,
    },
    titleText: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    descriptionText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    statusEarnedText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.brand.primary,
      paddingTop: spacing.xs,
    },
    pendingText: {
      ...typography.scale.caption,
      color: colors.text.muted,
      paddingTop: spacing.xs,
    },
    progressSection: {
      gap: spacing.xs,
      paddingTop: spacing.xs,
    },
    track: {
      height: 8,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    progressText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
