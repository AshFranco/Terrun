import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

const CHIP_ICON = 14;

export type ChipProps = {
  label: string;
  icon?: IconName;
  /** `outline` is for a secondary note next to other chips. */
  variant?: 'filled' | 'outline';
  testID?: string;
};

/** Short fact about a card: new zones, XP, state. It is not a button. */
export function Chip({ label, icon, variant = 'filled', testID }: ChipProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.chip, styles[variant]]} testID={testID}>
      {icon ? <Icon name={icon} size={CHIP_ICON} /> : null}
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    chip: {
      minHeight: 26,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    filled: {
      backgroundColor: colors.background.elevated,
      borderColor: colors.background.elevated,
    },
    outline: { borderColor: colors.border.strong },
    label: {
      ...typography.scale.note,
      ...typography.font.medium,
      color: colors.text.primary,
      flexShrink: 1,
    },
  });
}
