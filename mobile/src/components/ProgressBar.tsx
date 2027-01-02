import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, useTheme, type ColorPalette } from '@/theme';

export type ProgressBarProps = {
  /** Between 0 and 1. */
  ratio: number;
  accessibilityLabel: string;
  accessibilityValue?: { min: number; max: number; now: number };
  testID?: string;
};

export function ProgressBar({
  ratio,
  accessibilityLabel,
  accessibilityValue,
  testID,
}: ProgressBarProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const percent = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <View
      style={styles.track}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue ?? { min: 0, max: 100, now: percent }}
      testID={testID}
    >
      <View style={[styles.fill, { width: `${percent}%` }]} testID={testID && `${testID}-fill`} />
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    track: {
      height: 10,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      overflow: 'hidden',
    },
    fill: { height: '100%', borderRadius: radius.full, backgroundColor: colors.progress },
  });
}
