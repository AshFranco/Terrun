import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { ZoneStatus } from '@/api';
import { Card } from '@/components';
import { t, type TranslationKey } from '@/i18n';
import { icon, layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { ZoneLegendSample } from './ZoneLegendSample';

const LEGEND_ROWS: readonly { status: ZoneStatus; label: TranslationKey }[] = [
  { status: 'free', label: 'map.legend.free' },
  { status: 'in_progress', label: 'map.legend.inProgress' },
  { status: 'conquered', label: 'map.legend.conquered' },
  { status: 'owned_by_me', label: 'map.legend.ownedByMe' },
  { status: 'owned_by_other', label: 'map.legend.ownedByOther' },
];

/** Three hexagons of the legend button, from the P-07 design (44 x 44 box). */
const BUTTON_HEXAGONS = [
  '28.24,18.6 22,22.2 15.76,18.6 15.76,11.4 22,7.8 28.24,11.4',
  '20.24,31.6 14,35.2 7.76,31.6 7.76,24.4 14,20.8 20.24,24.4',
  '36.24,31.6 30,35.2 23.76,31.6 23.76,24.4 30,20.8 36.24,24.4',
] as const;
const BUTTON_STROKE = 1.8;

export type ZoneLegendProps = {
  /** Android's back button closes the legend only while the Map tab is the one on screen. */
  isFocused: boolean;
};

/**
 * Legend of the map (P-07, `CTZ-54`, D-62): a button over the map and a card with the five zone
 * states. The card is not modal: the map stays visible and usable above it.
 */
export function ZoneLegend({ isFocused }: ZoneLegendProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (!isOpen || !isFocused) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [close, isFocused, isOpen]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        onPress={() => setIsOpen((current) => !current)}
        accessibilityRole="button"
        accessibilityLabel={t('map.legend.open')}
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

      {isOpen ? (
        <View style={styles.cardArea} pointerEvents="box-none">
          <Card style={styles.card} testID="map-legend">
            <View style={styles.header}>
              <Text style={styles.title} accessibilityRole="header">
                {t('map.legend.title')}
              </Text>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={t('map.legend.close')}
                style={styles.closeButton}
                testID="map-legend-close"
              >
                <Ionicons name="close" size={icon.size} color={colors.text.primary} />
              </Pressable>
            </View>
            {/* Scrolls only when a large system font leaves no room for the five rows. */}
            <ScrollView style={styles.rows} contentContainerStyle={styles.rowsContent}>
              {LEGEND_ROWS.map(({ status, label }) => (
                <View key={status} style={styles.row} testID={`map-legend-row-${status}`}>
                  <ZoneLegendSample status={status} />
                  <Text style={styles.label}>{t(label)}</Text>
                </View>
              ))}
            </ScrollView>
          </Card>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    button: {
      position: 'absolute',
      top: spacing.md,
      right: spacing.lg,
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
    },
    buttonPressed: { backgroundColor: colors.background.elevated },
    /** The icon is drawn for the full 44 x 44 box, so it does not shift by the border. */
    buttonIcon: { position: 'absolute', top: -1, left: -1 },
    /** Starts below the button, so the card never covers it. */
    cardArea: {
      position: 'absolute',
      top: spacing.md + layout.minTouchTargetSize + spacing.md,
      left: spacing.lg,
      right: spacing.lg,
      bottom: spacing.md,
      justifyContent: 'flex-end',
    },
    card: {
      flexShrink: 1,
      borderRadius: radius.card,
      borderColor: colors.border.strong,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
      gap: 0,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { ...typography.scale.titleMd, color: colors.text.primary, flexShrink: 1 },
    closeButton: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rows: { flexGrow: 0 },
    rowsContent: { gap: spacing.xs },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    label: { ...typography.scale.body, color: colors.text.primary, flex: 1 },
  });
}
