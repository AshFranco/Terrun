import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type AuthBannerProps = {
  message: string;
  tone?: 'error' | 'info';
  testID?: string;
};

export function AuthBanner({
  message,
  tone = 'error',
  testID,
}: AuthBannerProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.base, tone === 'error' ? styles.error : styles.info]}
    >
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    base: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.background.surface,
    },
    // Border thickness distinguishes alerts from neutral notes without relying solely on color (CTZ-10).
    error: {
      borderWidth: 2,
      borderColor: colors.text.primary,
    },
    info: {
      borderWidth: 1,
      borderColor: colors.brand.primary,
    },
    text: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
  });
}
