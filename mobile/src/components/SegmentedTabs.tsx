import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type SegmentedTabsProps<TValue extends string> = {
  options: readonly { value: TValue; label: string }[];
  value: TValue;
  onChange: (next: TValue) => void;
  /** `inset` is for tabs inside a sheet, which already has the surface color. */
  variant?: 'surface' | 'inset';
  /** Prefix of the `testID` of every tab: `<prefix>-<value>`. */
  testIDPrefix: string;
};

/** Tabs inside a screen. The chosen one has another background and a bold text. */
export function SegmentedTabs<TValue extends string>({
  options,
  value,
  onChange,
  variant = 'surface',
  testIDPrefix,
}: SegmentedTabsProps<TValue>): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.track, styles[variant]]} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            style={[styles.tab, selected && styles.tabSelected]}
            testID={`${testIDPrefix}-${option.value}`}
          >
            <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    track: { flexDirection: 'row', borderRadius: radius.md, padding: spacing.xs / 2 },
    surface: { backgroundColor: colors.background.surface },
    inset: { backgroundColor: colors.background.primary },
    tab: {
      flex: 1,
      minHeight: layout.minTouchTargetSize,
      borderRadius: radius.md - 2,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    tabSelected: { backgroundColor: colors.background.elevated },
    label: {
      ...typography.scale.body,
      ...typography.font.medium,
      color: colors.text.secondary,
    },
    labelSelected: { ...typography.font.bold, color: colors.text.primary },
  });
}
