import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export type StatTileProps = {
  label: string;
  value: string;
  icon?: IconName;
  /** `inset` is for tiles inside a sheet or a card, which already have the surface color. */
  variant?: 'surface' | 'inset';
  /** Small tile, three in a row. */
  compact?: boolean;
  /** Spoken instead of the label and the value, for units that a screen reader misreads. */
  accessibilityLabel?: string;
  testID?: string;
};

export function StatTile({
  label,
  value,
  icon,
  variant = 'surface',
  compact = false,
  accessibilityLabel,
  testID,
}: StatTileProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View
      style={[styles.tile, compact && styles.tileCompact, styles[variant]]}
      accessible
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}`}
      testID={testID}
    >
      <View style={styles.labelRow}>
        {icon ? <Icon name={icon} size={17} color={colors.text.secondary} /> : null}
        <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
      </View>
      <Text
        style={[styles.value, compact && styles.valueCompact]}
        testID={testID ? `${testID}-value` : undefined}
      >
        {value}
      </Text>
    </View>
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
      minHeight: 58,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md - 1,
      paddingVertical: spacing.sm + 1,
      gap: spacing.xs - 1,
    },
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
  });
}
