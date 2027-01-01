import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { ZoneStatus } from '@/api';
import { Card } from '@/components';
import { t, type TranslationKey } from '@/i18n';
import { icon, layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { ZoneSwatch } from './ZoneSwatch';

const LEGEND_ROWS: readonly { status: ZoneStatus; label: TranslationKey }[] = [
  { status: 'free', label: 'map.legend.free' },
  { status: 'in_progress', label: 'map.legend.inProgress' },
  { status: 'conquered', label: 'map.legend.conquered' },
  { status: 'owned_by_me', label: 'map.legend.ownedByMe' },
  { status: 'owned_by_other', label: 'map.legend.ownedByOther' },
];

/** With large text the rows scroll instead of covering the whole map. */
const MAX_ROWS_HEIGHT = 300;

/** Three pointy-top hexagons on the 24 grid (approved drawing of P-07; Ionicons has none). */
const ICON_CENTRES = [
  { x: 12, y: 6.5 },
  { x: 6.8, y: 15.5 },
  { x: 17.2, y: 15.5 },
];

function iconHexagon({ x, y }: { x: number; y: number }): string {
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3 - Math.PI / 2;
    return `${(x + 4.8 * Math.cos(angle)).toFixed(2)},${(y + 4.8 * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');
}

export type MapLegendButtonProps = { isOpen: boolean; onPress: () => void };

/** Button of P-07 that opens and closes the legend (CTZ-54). */
export function MapLegendButton({ isOpen, onPress }: MapLegendButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={isOpen ? t('map.legend.close') : t('map.legend.open')}
      accessibilityState={{ expanded: isOpen }}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      testID="map-legend-button"
    >
      <Svg width={icon.size} height={icon.size}>
        {ICON_CENTRES.map((centre) => (
          <Polygon
            key={`${centre.x}`}
            points={iconHexagon(centre)}
            fill="none"
            stroke={colors.text.primary}
            strokeWidth={icon.stroke * 0.8}
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </Pressable>
  );
}

/**
 * Legend of P-07 (CTZ-54, RF-19): the five zone states with the same colors and patterns as the
 * map. It does not block the map, and the Android back button closes it.
 */
export function MapLegend({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  return (
    <Card style={styles.card} testID="map-legend">
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {t('map.legend.title')}
        </Text>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('map.legend.close')}
          style={styles.close}
          testID="map-legend-close"
        >
          <Ionicons name="close" size={icon.size} color={colors.text.primary} />
        </Pressable>
      </View>
      <ScrollView style={styles.rows} contentContainerStyle={styles.rowsContent}>
        {LEGEND_ROWS.map(({ status, label }) => (
          <View key={status} style={styles.row} accessible accessibilityLabel={t(label)}>
            <ZoneSwatch status={status} />
            <Text style={styles.label}>{t(label)}</Text>
          </View>
        ))}
      </ScrollView>
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    button: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      borderRadius: radius.md,
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.strong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonPressed: { backgroundColor: colors.background.elevated },
    card: { borderColor: colors.border.strong, paddingTop: spacing.sm, gap: 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { ...typography.scale.titleMd, color: colors.text.primary },
    close: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      marginRight: -spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rows: { flexGrow: 0, maxHeight: MAX_ROWS_HEIGHT },
    rowsContent: { gap: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    label: { ...typography.scale.body, color: colors.text.primary, flex: 1 },
  });
}
