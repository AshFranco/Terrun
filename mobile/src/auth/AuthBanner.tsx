import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { icon, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type AuthBannerProps = {
  message: string;
  tone?: 'error' | 'info' | 'success';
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
      style={[styles.base, styles[tone]]}
    >
      {tone === 'success' ? (
        <Ionicons name="checkmark-circle" size={icon.size} color={colors.brand.primary} />
      ) : null}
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
    // Without a border, so it is not taken for a text field
    success: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.background.elevated,
    },
    text: {
      ...typography.scale.label,
      flexShrink: 1,
      color: colors.text.primary,
    },
  });
}
