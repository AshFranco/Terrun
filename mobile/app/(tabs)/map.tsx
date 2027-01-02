import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isValidZoneH3, useMyOwnedZonesQuery, usePublicSettingsQuery } from '@/api';
import { Icon, Notice } from '@/components';
import { t } from '@/i18n';
import { BaseMap, type MapViewport } from '@/map/base';
import {
  MapLegend,
  MapLegendButton,
  ZonesLayer,
  useViewportZones,
  type ViewportBbox,
} from '@/map/zones';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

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
  const openLegend = useCallback(() => setIsLegendOpen(true), []);

  const territorySettings = publicSettingsQuery.data?.territory;
  const zoneResolution = territorySettings?.zoneResolution;
  const zones = useViewportZones(viewport, isFocused, zoneResolution);

  const ownedZonesQuery = useMyOwnedZonesQuery(isFocused);
  const atRiskH3 = useMemo(
    () =>
      new Set((ownedZonesQuery.data ?? []).filter((zone) => zone.isAtRisk).map((zone) => zone.h3)),
    [ownedZonesQuery.data],
  );

  const handleSelectZone = useCallback(
    (h3: string) => {
      if (!isValidZoneH3(h3)) {
        return;
      }

      router.push(`/zone/${h3.toLowerCase()}` as Href);
    },
    [router],
  );

  const isTooFar = zones.isBboxTooLarge;
  const hasZonesError = zones.isError && !hasMapStyleError;
  const notices =
    isTooFar || hasZonesError ? (
      <>
        {hasZonesError ? (
          <Notice
            icon="wifi-off"
            title={t('map.zones.loadFailedTitle')}
            message={t('map.zones.loadFailed')}
            variant="floating"
            action={{
              label: t('map.zones.retry'),
              onPress: zones.refetch,
              testID: 'map-zones-retry-button',
            }}
            testID="map-zones-error-banner"
          />
        ) : null}
        {isTooFar ? (
          <View style={styles.zoomPill} testID="map-zones-zoom-in-banner">
            <Icon name="hexagon" size={16} />
            <Text style={styles.zoomPillText}>{t('map.zones.zoomInPrompt')}</Text>
          </View>
        ) : null}
      </>
    ) : null;

  return (
    <View style={styles.screen}>
      <BaseMap
        isFocused={isFocused}
        refreshTrigger={focusGeneration}
        onViewportChange={handleViewportChange}
        onStyleErrorChange={setHasMapStyleError}
        onRetryStyle={zones.refetch}
        title={t('tabs.map')}
        notices={notices}
        controls={<MapLegendButton isOpen={isLegendOpen} onPress={openLegend} />}
      >
        <ZonesLayer
          collection={zones.collection}
          bounds={zones.bounds}
          boundsList={zones.boundsList}
          zoneResolution={zoneResolution}
          conquestThreshold={territorySettings?.conquestThreshold}
          atRiskH3={atRiskH3}
          onSelectZone={handleSelectZone}
        />
      </BaseMap>

      <MapLegend
        isOpen={isLegendOpen && isFocused}
        onClose={closeLegend}
        conquestThreshold={territorySettings?.conquestThreshold}
        ownershipWindowDays={territorySettings?.ownershipWindowDays}
      />
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1 },
    zoomPill: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 34,
      backgroundColor: colors.background.surface,
      borderRadius: radius.full,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    zoomPillText: { ...typography.scale.label, color: colors.text.primary, flexShrink: 1 },
  });
}
