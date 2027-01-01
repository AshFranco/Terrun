import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PillSelector } from '@/components';
import { spacing, typography, useTheme } from '@/theme';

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

/** Single-choice selector built as an accessible radio group of pills with its label. */
export function ChoiceChips<TValue extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  testIDPrefix,
}: ChoiceChipsProps<TValue>): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.text.primary }]}>{label}</Text>
      <PillSelector
        accessibilityLabel={label}
        options={options}
        value={value}
        onChange={onChange}
        disabled={disabled}
        testIDPrefix={testIDPrefix}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  label: typography.scale.label,
});
