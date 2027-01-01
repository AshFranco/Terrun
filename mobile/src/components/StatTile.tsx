import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export type StatTileProps = {
  label: string;
  /** Without a value the tile shows `placeholder`, in gray. */
  value: string | null;
  placeholder?: string;
  icon?: IconName;
  /** `inset` is for tiles inside a sheet or a card, which already have the surface color. */
  variant?: 'surface' | 'inset';
  /** Small tile, three in a row. */
  compact?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /** Spoken instead of the label and the value, for units that a screen reader misreads. */
  accessibilityLabel?: string;
  testID?: string;
};

export function StatTile({
  label,
  value,
  placeholder = '',
  icon,
  variant = 'surface',
  compact = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  testID,
}: StatTileProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const shown = value ?? placeholder;
  const spoken = accessibilityLabel ?? `${label}: ${shown}`;
  const tileStyle = [styles.tile, compact && styles.tileCompact, styles[variant]];
  const content = (
    <>
      <View style={styles.labelRow}>
        {icon ? <Icon name={icon} size={17} color={colors.text.secondary} /> : null}
        <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
      </View>
      <Text
        style={[
          styles.value,
          compact && styles.valueCompact,
          value === null && styles.valuePlaceholder,
        ]}
        testID={testID ? `${testID}-value` : undefined}
      >
        {shown}
      </Text>
    </>
  );

  if (!onPress) {
    return (
      <View style={tileStyle} accessible accessibilityLabel={spoken} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [...tileStyle, pressed && styles.tilePressed]}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}

/** Row of tiles of the same width that wraps when the text is large. */
export function StatGrid({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return <View style={[gridStyle.grid, style]}>{children}</View>;
}

const gridStyle = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 76,
      borderRadius: radius.tile,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.md,
      gap: spacing.sm,
    },
    tileCompact: {
      flexBasis: '30%',
      // The last row keeps the width of the others when it has fewer tiles.
      maxWidth: '32%',
      minHeight: 58,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md - 1,
      paddingVertical: spacing.sm + 1,
      gap: spacing.xs - 1,
    },
    tilePressed: { backgroundColor: colors.background.elevated },
    surface: { backgroundColor: colors.background.surface },
    inset: { backgroundColor: colors.background.primary },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    label: { ...typography.scale.bodySm, color: colors.text.secondary, flexShrink: 1 },
    labelCompact: typography.scale.note,
    value: {
      ...typography.font.bold,
      ...typography.tabularNumbers,
      fontSize: 18,
      lineHeight: 24,
      color: colors.text.primary,
    },
    valueCompact: { fontSize: 15, lineHeight: 20 },
    valuePlaceholder: {
      ...typography.font.regular,
      fontSize: 15,
      color: colors.text.secondary,
    },
  });
}
