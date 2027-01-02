import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { layout, opacity, typography, useTheme, type ColorPalette } from '@/theme';

export type LinkLineProps = {
  question: string;
  action: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
};

/** «¿Aún no tienes cuenta? **Crear cuenta**»: one line, one target. */
export function LinkLine({
  question,
  action,
  onPress,
  disabled = false,
  testID,
}: LinkLineProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${question} ${action}`}
      accessibilityState={{ disabled }}
      style={[styles.line, disabled && styles.disabled]}
      testID={testID}
    >
      <Text style={styles.question}>
        {question} <Text style={styles.action}>{action}</Text>
      </Text>
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    line: {
      minHeight: layout.minTouchTargetSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    question: { ...typography.scale.body, color: colors.text.secondary, textAlign: 'center' },
    action: { ...typography.font.bold, color: colors.text.primary },
    disabled: { opacity: opacity.disabled },
  });
}
