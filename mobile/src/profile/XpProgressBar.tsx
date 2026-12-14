import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { XpReason } from '@/api';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type LevelProgressSummary = {
  inLevelXp: number;
  levelSpanXp: number;
  remainingXp: number;
  progressRatio: number;
  progressPercent: number;
  nextLevel: number;
};

/**
 * Pure progress calculation between `currentLevelXp` and `nextLevelXp` (`LLD §3.3`, `D-44`, `MT-17`).
 * Level thresholds always come from `GET /api/v1/me/xp`; no curve parameters are hardcoded in the app.
 */
export function computeLevelProgress(input: {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
}): LevelProgressSummary {
  const safeLevel = Math.max(1, Math.floor(input.level));
  const span = Math.max(0, input.nextLevelXp - input.currentLevelXp);
  const inLevelXp =
    span > 0 ? Math.min(span, Math.max(0, input.totalXp - input.currentLevelXp)) : 0;
  const remainingXp = Math.max(0, input.nextLevelXp - input.totalXp);
  const progressRatio = span > 0 ? Math.min(1, Math.max(0, inLevelXp / span)) : 0;

  return {
    inLevelXp,
    levelSpanXp: span,
    remainingXp,
    progressRatio,
    progressPercent: Math.round(progressRatio * 100),
    nextLevel: safeLevel + 1,
  };
}

export function formatXpReasonLabel(reason: XpReason): string {
  switch (reason) {
    case 'distance':
      return t('myProfile.xp.reasons.distance');
    case 'conquest':
      return t('myProfile.xp.reasons.conquest');
    case 'ownership':
      return t('myProfile.xp.reasons.ownership');
    case 'steal':
      return t('myProfile.xp.reasons.steal');
    case 'achievement':
      return t('myProfile.xp.reasons.achievement');
    case 'challenge':
      return t('myProfile.xp.reasons.challenge');
    case 'adjustment':
      return t('myProfile.xp.reasons.adjustment');
  }
}

export function formatSignedXp(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${amount} XP`;
}

export type XpProgressBarProps = {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  /** Optional XP earned in a single activity (reusable in `P-09` post-run summary, `CTZ-57`). */
  xpEarned?: number | null;
  testID?: string;
};

export function XpProgressBar({
  level,
  totalXp,
  currentLevelXp,
  nextLevelXp,
  xpEarned,
  testID = 'xp-progress-bar',
}: XpProgressBarProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const progress = computeLevelProgress({ level, totalXp, currentLevelXp, nextLevelXp });

  return (
    <View style={styles.container} testID={testID}>
      <View style={styles.headerRow}>
        <Text style={styles.levelHeading} testID={`${testID}-level`}>
          {t('myProfile.xp.levelHeading', { level: Math.max(1, Math.floor(level)) })}
        </Text>
        <Text style={styles.fractionText} testID={`${testID}-fraction`}>
          {t('myProfile.xp.progressFraction', {
            current: progress.inLevelXp,
            target: progress.levelSpanXp,
          })}
        </Text>
      </View>

      {typeof xpEarned === 'number' && xpEarned > 0 ? (
        <View style={styles.earnedBadge} testID={`${testID}-earned-badge`}>
          <Text style={styles.earnedBadgeText}>
            {t('myProfile.xp.earnedBadge', { amount: xpEarned })}
          </Text>
        </View>
      ) : null}

      <View
        style={styles.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('myProfile.xp.percentAccessibility', {
          nextLevel: progress.nextLevel,
          percent: progress.progressPercent,
        })}
        accessibilityValue={{
          min: currentLevelXp,
          max: nextLevelXp,
          now: Math.min(nextLevelXp, Math.max(currentLevelXp, totalXp)),
        }}
        testID={`${testID}-track`}
      >
        <View
          style={[styles.fill, { width: `${progress.progressPercent}%` }]}
          testID={`${testID}-fill`}
        />
      </View>

      <Text style={styles.remainingText} testID={`${testID}-remaining`}>
        {t('myProfile.xp.remainingToNext', {
          remaining: progress.remainingXp,
          nextLevel: progress.nextLevel,
        })}
      </Text>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      gap: spacing.xs,
      paddingTop: spacing.xs,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    levelHeading: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    fractionText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
      fontVariant: ['tabular-nums'],
    },
    earnedBadge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.brand.primary,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    earnedBadgeText: {
      ...typography.scale.caption,
      color: colors.brand.onPrimary,
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 10,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    remainingText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
      fontVariant: ['tabular-nums'],
    },
  });
}
