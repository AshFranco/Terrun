import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { AchievementResponse } from '@/api';
import { BottomSheet, Button, Chip, ProgressBar } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatLocalDate } from '@/utils';

import { AchievementMedal } from './AchievementBadge';
import { computeAchievementRatio, formatAchievementProgressText } from './achievementLabels';

const MEDAL_SIZE = 126;

export type AchievementSheetProps = {
  /** `null` closes the sheet. */
  achievement: AchievementResponse | null;
  onClose: () => void;
};

/** Why an achievement was earned, or how much is missing. */
export function AchievementSheet({
  achievement,
  onClose,
}: AchievementSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const ratio = achievement
    ? computeAchievementRatio(achievement.progress, achievement.target)
    : null;
  const progressText = achievement ? formatAchievementProgressText(achievement) : null;
  const status = !achievement?.isEarned
    ? t('achievements.pendingStatus')
    : achievement.earnedAt
      ? t('achievements.earnedOn', { date: formatLocalDate(achievement.earnedAt) })
      : t('achievements.earnedStatus');

  return (
    <BottomSheet
      isOpen={achievement !== null}
      title={achievement?.name ?? ''}
      onClose={onClose}
      testID="achievement-sheet"
    >
      {achievement ? (
        <View style={styles.content}>
          <AchievementMedal achievement={achievement} size={MEDAL_SIZE} />
          <Text style={styles.description}>{achievement.description}</Text>
          {!achievement.isEarned && ratio !== null && progressText !== null ? (
            <View style={styles.progress}>
              <ProgressBar ratio={ratio} accessibilityLabel={progressText} />
              <Text style={styles.progressText} testID="achievement-sheet-progress">
                {progressText}
              </Text>
            </View>
          ) : null}
          <View style={styles.chips}>
            <Chip
              icon={achievement.isEarned ? 'circle-check' : 'lock'}
              label={status}
              testID="achievement-sheet-status"
            />
            <Chip label={t('achievements.xpBadge', { xp: achievement.xp })} />
          </View>
          <Button
            label={t('achievements.close')}
            variant="secondary"
            onPress={onClose}
            fullWidth
            testID="achievement-sheet-done"
          />
        </View>
      ) : null}
    </BottomSheet>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    content: { alignItems: 'center', gap: spacing.lg },
    description: {
      ...typography.scale.body,
      color: colors.text.secondary,
      textAlign: 'center',
    },
    progress: { alignSelf: 'stretch', gap: spacing.xs },
    progressText: {
      ...typography.scale.bodySm,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
    },
  });
}
