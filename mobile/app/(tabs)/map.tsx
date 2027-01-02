import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isValidZoneH3, usePublicSettingsQuery } from '@/api';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { BaseMap, isNativeMapLibreAvailable, type MapViewport } from '@/map/base';
import {
  MapLegend,
  MapLegendButton,
  ZonesLayer,
  useViewportZones,
  type ViewportBbox,
} from '@/map/zones';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** Height of the legend button row, so banners and compass start below it. */
const LEGEND_ROW_HEIGHT = spacing.md + layout.minTouchTargetSize;

/**
 * P-07 (`CTZ-21`, `CTZ-43`, `CTZ-54`, `RF-19`, `D-62`, `D-87`): base MapLibre map + interactive H3
 * territory layer. Tapping any zone opens its `P-13` detail screen (`/zone/[h3]`).
 */
export default function MapScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [isFocused, setIsFocused] = useState(true);
  const [focusGeneration, setFocusGeneration] = useState(0);
  const [viewport, setViewport] = useState<ViewportBbox | null>(null);
  const [hasMapStyleError, setHasMapStyleError] = useState(false);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const hasNativeMap = isNativeMapLibreAvailable();
  const publicSettingsQuery = usePublicSettingsQuery();

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setFocusGeneration((current) => current + 1);
      return () => {
        setIsFocused(false);
      };
    }, []),
  );

  const handleViewportChange = useCallback((nextViewport: MapViewport) => {
    setViewport({ bboxParam: nextViewport.bboxParam, bounds: nextViewport.bounds });
  }, []);

  const closeLegend = useCallback(() => setIsLegendOpen(false), []);
  const toggleLegend = useCallback(() => setIsLegendOpen((current) => !current), []);

  const zones = useViewportZones(viewport, isFocused);
  const zoneResolution = publicSettingsQuery.data?.territory.zoneResolution;

  const handleSelectZone = useCallback(
    (h3: string) => {
      if (!isValidZoneH3(h3)) {
        return;
      }

      router.push(`/zone/${h3.toLowerCase()}` as Href);
    },
    [router],
  );

  const overlay = (
    <View style={styles.bottomOverlay} pointerEvents="box-none">
      {zones.isBboxTooLarge ? (
        <View style={styles.zoomPill} testID="map-zones-zoom-in-banner">
          <Text style={styles.zoomPillText}>{t('map.zones.zoomInPrompt')}</Text>
        </View>
      ) : null}

      {zones.isError && !hasMapStyleError ? (
        <Card style={styles.errorCard} testID="map-zones-error-banner">
          <Text style={styles.errorText}>{t('map.zones.loadFailed')}</Text>
          <Button
            label={t('map.zones.retry')}
            variant="secondary"
            onPress={zones.refetch}
            testID="map-zones-retry-button"
          />
        </Card>
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <BaseMap
        isFocused={isFocused}
        refreshTrigger={focusGeneration}
        onViewportChange={handleViewportChange}
        onStyleErrorChange={setHasMapStyleError}
        onRetryStyle={zones.refetch}
        overlay={overlay}
        topInset={LEGEND_ROW_HEIGHT}
      >
        <ZonesLayer
          collection={zones.collection}
          bounds={zones.bounds}
          zoneResolution={zoneResolution}
          onSelectZone={handleSelectZone}
        />
      </BaseMap>

      {hasNativeMap ? (
        <View style={styles.legendButton}>
          <MapLegendButton isOpen={isLegendOpen} onPress={toggleLegend} />
        </View>
      ) : null}

      {/* Above the whole map, recenter button included. Only while the tab is focused, so its
          back-button handler never acts on another screen. */}
      {hasNativeMap && isLegendOpen && isFocused ? (
        <View style={styles.legend} pointerEvents="box-none">
          <MapLegend onClose={closeLegend} />
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1 },
    legendButton: { position: 'absolute', top: spacing.md, right: spacing.lg },
    /** From below the button to the bottom, so the card never covers the button. */
    legend: {
      position: 'absolute',
      top: LEGEND_ROW_HEIGHT + spacing.md,
      left: spacing.lg,
      right: spacing.lg,
      bottom: spacing.lg,
      justifyContent: 'flex-end',
    },
    bottomOverlay: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.xxl + spacing.xxl,
      bottom: spacing.lg,
      gap: spacing.sm,
    },
    zoomPill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.background.surface,
      borderColor: colors.border.strong,
      borderWidth: 1,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    zoomPillText: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    errorCard: {
      borderColor: colors.border.strong,
      gap: spacing.sm,
    },
    errorText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
  });
}
