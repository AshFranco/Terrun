import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { XpReason } from '@/api';
import { ProgressBar } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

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
      {typeof xpEarned !== 'number' ? (
        <LevelHeading level={level} totalXp={totalXp} testID={testID} />
      ) : (
        <View style={[styles.row, styles.headingRow]}>
          <Text style={styles.earned} testID={`${testID}-earned-badge`}>
            {xpEarned > 0
              ? t('myProfile.xp.earnedTitle', { amount: xpEarned })
              : t('myProfile.xp.noneEarnedTitle')}
          </Text>
          <Text style={[styles.fraction, styles.secondary]} testID={`${testID}-level`}>
            {t('myProfile.xp.levelShort', { level: Math.max(1, Math.floor(level)) })}
          </Text>
        </View>
      )}

      <ProgressBar
        ratio={progress.progressRatio}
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
      />

      <View style={styles.row}>
        <Text style={styles.fraction} testID={`${testID}-fraction`}>
          {t('myProfile.xp.progressFraction', {
            current: progress.inLevelXp,
            target: progress.levelSpanXp,
          })}
        </Text>
        <Text style={[styles.fraction, styles.secondary]} testID={`${testID}-remaining`}>
          {t('myProfile.xp.remainingToNext', {
            remaining: progress.remainingXp,
            nextLevel: progress.nextLevel,
          })}
        </Text>
      </View>
    </View>
  );
}

/** Level and total XP, also while the progress is not available. */
export function LevelHeading({
  level,
  totalXp,
  testID,
}: {
  level: number;
  totalXp: number;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.row, styles.headingRow]}>
      <Text style={styles.level} testID={`${testID}-level`}>
        {t('myProfile.xp.levelHeading', { level: Math.max(1, Math.floor(level)) })}
      </Text>
      <Text style={styles.total} testID={`${testID}-total`}>
        {t('myProfile.xp.total', { amount: totalXp })}
      </Text>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: { gap: spacing.sm, alignItems: 'stretch' },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: spacing.sm,
    },
    headingRow: { alignItems: 'flex-end' },
    earned: { ...typography.scale.titleSm, color: colors.text.primary, flexShrink: 1 },
    level: { ...typography.scale.headline, color: colors.text.primary },
    total: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    fraction: {
      ...typography.scale.bodySm,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    secondary: { color: colors.text.secondary },
  });
}
