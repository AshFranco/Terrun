import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isValidChallengeId, type ChallengeResponse } from '@/api';
import { Card } from '@/components';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import {
  computeChallengeRatio,
  formatChallengeMetricValue,
  formatChallengeStatusLabel,
} from './challengeLabels';

export type ChallengeCardProps = {
  challenge: ChallengeResponse;
  onPress: (challengeId: string) => void;
};

export function ChallengeCard({ challenge, onPress }: ChallengeCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isEnrolled = challenge.mine !== null;
  const isCompleted = challenge.mine?.completedAt !== null && challenge.mine !== null;
  const ratio = challenge.mine ? computeChallengeRatio(challenge.mine.progress, challenge.goal) : 0;
  const canOpen = isValidChallengeId(challenge.id);

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!canOpen}
      onPress={() => {
        if (canOpen) {
          onPress(challenge.id);
        }
      }}
      style={styles.pressable}
      testID={`challenge-card-${challenge.id}`}
    >
      <Card style={[styles.card, isEnrolled ? styles.enrolledCard : undefined]}>
        <View style={styles.topRow}>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{formatChallengeStatusLabel(challenge.status)}</Text>
          </View>
          <View style={styles.badgesGroup}>
            {isCompleted ? (
              <View style={styles.highlightBadge}>
                <Text style={styles.highlightBadgeText}>{t('challenges.completedBadge')}</Text>
              </View>
            ) : isEnrolled ? (
              <View style={styles.highlightBadge}>
                <Text style={styles.highlightBadgeText}>{t('challenges.enrolledBadge')}</Text>
              </View>
            ) : null}
            <View style={styles.xpBadge}>
              <Text style={styles.xpBadgeText}>
                {t('challenges.xpBadge', { xp: challenge.xp })}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.titleText}>{challenge.title}</Text>
        <Text style={styles.descriptionText}>{challenge.description}</Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            {t('challenges.goalLine', {
              goal: formatChallengeMetricValue(challenge.metric, challenge.goal),
            })}
          </Text>
          <Text style={styles.metaText}>
            {t('challenges.participantsLine', { count: challenge.participants })}
          </Text>
        </View>

        {challenge.mine ? (
          <View style={styles.progressSection}>
            <View
              style={styles.track}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
            >
              <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
            </View>
            <Text style={styles.progressText}>
              {`${formatChallengeMetricValue(challenge.metric, challenge.mine.progress)} / ${formatChallengeMetricValue(challenge.metric, challenge.goal)}`}
            </Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    pressable: {
      minHeight: layout.minTouchTargetSize,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    enrolledCard: {
      borderColor: colors.brand.primary,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    badgesGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    statusBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    statusText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    highlightBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    highlightBadgeText: {
      ...typography.scale.caption,
      color: colors.brand.onPrimary,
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
    titleText: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    descriptionText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    metaText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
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
      color: colors.brand.primary,
    },
  });
}
