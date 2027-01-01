import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, opacity, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const PILL_HEIGHT = 36;
/** The pill is lower than the minimum touch target, so the touch area grows around it. */
const TOUCH_MARGIN = (layout.minTouchTargetSize - PILL_HEIGHT) / 2;

export type PillSelectorProps<TValue extends string> = {
  /** What is being chosen, for screen readers. */
  accessibilityLabel: string;
  options: readonly { value: TValue; label: string }[];
  value: TValue | null;
  onChange: (next: TValue) => void;
  disabled?: boolean;
  /** Prefix of the `testID` of every pill: `<prefix>-<value>`. */
  testIDPrefix: string;
};

/** One choice among a few. The chosen one is filled and bold, without using the accent color. */
export function PillSelector<TValue extends string>({
  accessibilityLabel,
  options,
  value,
  onChange,
  disabled = false,
  testIDPrefix,
}: PillSelectorProps<TValue>): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            hitSlop={{ top: TOUCH_MARGIN, bottom: TOUCH_MARGIN }}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled }}
            style={[styles.pill, selected && styles.pillSelected, disabled && styles.disabled]}
            testID={`${testIDPrefix}-${option.value}`}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    pill: {
      minHeight: PILL_HEIGHT,
      minWidth: layout.minTouchTargetSize,
      paddingHorizontal: spacing.lg,
      borderRadius: PILL_HEIGHT / 2,
      borderWidth: 1,
      borderColor: colors.border.strong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillSelected: { backgroundColor: colors.text.primary, borderColor: colors.text.primary },
    label: { ...typography.scale.label, color: colors.text.primary },
    labelSelected: { ...typography.font.bold, color: colors.background.primary },
    disabled: { opacity: opacity.disabled },
  });
}
