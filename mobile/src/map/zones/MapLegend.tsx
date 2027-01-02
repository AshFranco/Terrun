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

/** Three hexagons of the button, in its 44 x 44 box (approved drawing of P-07; Ionicons has none). */
const BUTTON_HEXAGONS = [
  '28.24,18.6 22,22.2 15.76,18.6 15.76,11.4 22,7.8 28.24,11.4',
  '20.24,31.6 14,35.2 7.76,31.6 7.76,24.4 14,20.8 20.24,24.4',
  '36.24,31.6 30,35.2 23.76,31.6 23.76,24.4 30,20.8 36.24,24.4',
] as const;
const BUTTON_STROKE = 1.8;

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
      <Svg
        width={layout.minTouchTargetSize}
        height={layout.minTouchTargetSize}
        style={styles.buttonIcon}
      >
        {BUTTON_HEXAGONS.map((points) => (
          <Polygon
            key={points}
            points={points}
            fill="none"
            stroke={colors.text.primary}
            strokeWidth={BUTTON_STROKE}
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
    },
    buttonPressed: { backgroundColor: colors.background.elevated },
    /** The icon fills the whole box, so the border must not push it. */
    buttonIcon: { position: 'absolute', top: -1, left: -1 },
    card: { flexShrink: 1, borderColor: colors.border.strong, paddingTop: spacing.sm, gap: 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { ...typography.scale.titleMd, color: colors.text.primary, flexShrink: 1 },
    close: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      marginRight: -spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    /** Scrolls only when large text leaves no room for the five rows. */
    rows: { flexGrow: 0 },
    rowsContent: { gap: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    label: { ...typography.scale.body, color: colors.text.primary, flex: 1 },
  });
}
