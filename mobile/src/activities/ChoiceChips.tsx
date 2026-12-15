import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type ChoiceOption<TValue extends string> = {
  value: TValue;
  label: string;
};

export type ChoiceChipsProps<TValue extends string> = {
  /** Visible group label, already translated. */
  label: string;
  options: readonly ChoiceOption<TValue>[];
  value: TValue | null;
  onChange: (next: TValue) => void;
  disabled?: boolean;
  /** Prefix of the `testID` of every chip: `<prefix>-<value>`. */
  testIDPrefix: string;
};

/** Single-choice selector built as an accessible radio group with 44 pt touch targets. */
export function ChoiceChips<TValue extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  testIDPrefix,
}: ChoiceChipsProps<TValue>): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              testID={`${testIDPrefix}-${option.value}`}
              onPress={() => onChange(option.value)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ selected, disabled }}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    group: {
      gap: spacing.xs,
    },
    label: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipSelected: {
      borderWidth: 2,
      borderColor: colors.brand.primary,
      backgroundColor: colors.brand.primary,
    },
    chipText: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    chipTextSelected: {
      color: colors.brand.onPrimary,
      fontWeight: typography.weight.bold,
    },
  });
}
