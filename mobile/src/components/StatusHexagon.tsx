import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { icon, spacing, typography, useTheme, type ColorPalette } from '@/theme';

/**
 * State of P-08 as a hexagon, the shape of Terrun (P-08 v3.1). The state never relies on color
 * alone: each variant has its own outline and icon, and the label is always next to it.
 * - `idle`: dashed, neutral (no run yet). `searching`: dashed, cyan, locating icon.
 * - `recording`: filled cyan. `paused` / `autoPaused`: outline with a pause or a clock icon.
 * - `locationOff`: outline with a crossed-out location (no permission or GPS off).
 * Only `searching` and `recording` use the accent: the screen's buttons stay neutral then.
 */
export type StatusHexagonVariant =
  'idle' | 'searching' | 'recording' | 'paused' | 'autoPaused' | 'locationOff';

export type StatusHexagonProps = {
  variant: StatusHexagonVariant;
  /** Already-translated state text: callers pass `t('...')`. */
  label: string;
  /** Optional line under the label, also already translated. */
  help?: string;
  testID?: string;
};

const HEXAGON_SIZE = icon.size + spacing.xs;
const GLYPH_SIZE = typography.size.sm;

function hexagonPoints(size: number, strokeWidth: number): string {
  const center = size / 2;
  const radius = center - strokeWidth / 2;
  return Array.from({ length: 6 }, (_, corner) => {
    const angle = (Math.PI / 180) * (60 * corner - 90);
    return `${center + radius * Math.cos(angle)},${center + radius * Math.sin(angle)}`;
  }).join(' ');
}

type Appearance = { stroke: string; fill: string; dashed: boolean; glyph: React.ReactNode };

function appearance(variant: StatusHexagonVariant, colors: ColorPalette): Appearance {
  const neutral = colors.text.primary;
  const glyph = (name: React.ComponentProps<typeof Ionicons>['name'], color: string) => (
    <Ionicons name={name} size={GLYPH_SIZE} color={color} />
  );
  switch (variant) {
    case 'idle':
      return {
        stroke: colors.text.secondary,
        fill: 'none',
        dashed: true,
        glyph: glyph('locate-outline', colors.text.secondary),
      };
    case 'searching':
      return {
        stroke: colors.brand.primary,
        fill: 'none',
        dashed: true,
        glyph: glyph('locate', colors.brand.primary),
      };
    case 'recording':
      return {
        stroke: colors.brand.primary,
        fill: colors.brand.primary,
        dashed: false,
        glyph: glyph('ellipse', colors.brand.onPrimary),
      };
    case 'paused':
      return { stroke: neutral, fill: 'none', dashed: false, glyph: glyph('pause', neutral) };
    case 'autoPaused':
      return {
        stroke: neutral,
        fill: 'none',
        dashed: false,
        glyph: glyph('time-outline', neutral),
      };
    case 'locationOff':
      return {
        stroke: neutral,
        fill: 'none',
        dashed: false,
        glyph: (
          <MaterialCommunityIcons name="map-marker-off-outline" size={GLYPH_SIZE} color={neutral} />
        ),
      };
  }
}

export function StatusHexagon({
  variant,
  label,
  help,
  testID,
}: StatusHexagonProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const look = appearance(variant, colors);

  return (
    <View
      testID={testID}
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={help ? `${label}. ${help}` : label}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.hexagon} testID={testID ? `${testID}-${variant}` : undefined}>
        <Svg width={HEXAGON_SIZE} height={HEXAGON_SIZE} style={StyleSheet.absoluteFill}>
          <Polygon
            points={hexagonPoints(HEXAGON_SIZE, icon.stroke)}
            stroke={look.stroke}
            strokeWidth={icon.stroke}
            strokeDasharray={look.dashed ? `${icon.stroke} ${icon.stroke}` : undefined}
            strokeLinejoin="round"
            fill={look.fill}
          />
        </Svg>
        {look.glyph}
      </View>
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {help ? <Text style={styles.help}>{help}</Text> : null}
      </View>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    hexagon: {
      width: HEXAGON_SIZE,
      height: HEXAGON_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1, gap: spacing.xs },
    label: { ...typography.scale.titleMd, color: colors.text.primary },
    help: { ...typography.scale.label, color: colors.text.secondary },
  });
}
