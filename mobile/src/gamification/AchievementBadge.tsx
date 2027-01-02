import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AchievementResponse } from '@/api';
import { HexBadge, Icon } from '@/components';
import { t } from '@/i18n';
import { opacity, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { achievementIcon, formatAchievementProgressText } from './achievementLabels';

const BADGE_SIZE = 84;
const ICON_RATIO = 1 / 3;

/** Hexagonal medal. One that is not earned has a dashed border and a lock. */
export function AchievementMedal({
  achievement,
  size = BADGE_SIZE,
}: {
  achievement: AchievementResponse;
  size?: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { isEarned } = achievement;
  return (
    <HexBadge
      size={size}
      color={isEarned ? colors.progress : colors.border.strong}
      fill={isEarned ? colors.progress : undefined}
      fillOpacity={isEarned ? opacity.fillHeaderZone : undefined}
      dashed={!isEarned}
    >
      <Icon
        name={isEarned ? achievementIcon(achievement.icon) : 'lock'}
        size={Math.round(size * ICON_RATIO)}
      />
    </HexBadge>
  );
}

export type AchievementBadgeProps = {
  achievement: AchievementResponse;
  onPress: (achievement: AchievementResponse) => void;
};

/** One medal of the grid of P-24. */
export function AchievementBadge({
  achievement,
  onPress,
}: AchievementBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const xp = t('achievements.xpBadge', { xp: achievement.xp });
  const status = achievement.isEarned
    ? t('achievements.earnedStatus')
    : (formatAchievementProgressText(achievement) ?? t('achievements.pendingStatus'));

  return (
    <Pressable
      onPress={() => onPress(achievement)}
      accessibilityRole="button"
      accessibilityLabel={[achievement.name, status, xp].join('. ')}
      style={({ pressed }) => [styles.badge, pressed && styles.pressed]}
      testID={`achievement-card-${achievement.code}`}
    >
      <AchievementMedal achievement={achievement} />
      <View style={styles.texts}>
        <Text style={styles.name} numberOfLines={2}>
          {achievement.name}
        </Text>
        <Text style={styles.xp}>{xp}</Text>
      </View>
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    badge: { alignItems: 'center', gap: spacing.xs + 2 },
    pressed: { opacity: opacity.pressed },
    texts: { alignItems: 'center' },
    name: {
      ...typography.scale.note,
      ...typography.font.bold,
      color: colors.text.primary,
      textAlign: 'center',
    },
    xp: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
