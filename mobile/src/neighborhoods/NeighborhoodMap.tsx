import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useMyOwnedZonesQuery, usePublicSettingsQuery, type NeighborhoodGeometry } from '@/api';
import { t } from '@/i18n';
import {
  MAP_STYLE_LOAD_TIMEOUT_MS,
  formatBboxParam,
  isNativeMapLibreAvailable,
  loadMapLibreModule,
  resolveMapStyle,
} from '@/map/base';
import { ZonesLayer, useViewportZones, type ViewportBbox } from '@/map/zones';
import { opacity, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import {
  BOUNDARY_VIEWBOX_HEIGHT,
  BOUNDARY_VIEWBOX_WIDTH,
  buildNeighborhoodSvgPath,
  computeNeighborhoodBounds,
  type NeighborhoodBounds,
} from './neighborhoodBoundary';

/** Room for the status bar above and for the sheet of the screen below. */
const FRAME_PADDING = { top: 48, right: 64, bottom: 44, left: 64 };

export type NeighborhoodMapProps = {
  geometry: NeighborhoodGeometry;
  height: number;
  accessibilityLabel: string;
};

/**
 * Limit of a neighborhood over the real map with its zones (P-34). It is a still picture: gestures
 * are off so the page scrolls over it. Without the native map (Expo Go) it draws only the limit.
 */
export function NeighborhoodMap({
  geometry,
  height,
  accessibilityLabel,
}: NeighborhoodMapProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const bounds = useMemo(() => computeNeighborhoodBounds(geometry), [geometry]);
  if (!bounds) {
    return null;
  }
  return (
    <View
      style={[styles.frame, { height }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID="neighborhood-boundary-drawing"
    >
      {isNativeMapLibreAvailable() ? (
        <ZonesMap geometry={geometry} bounds={bounds} />
      ) : (
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${BOUNDARY_VIEWBOX_WIDTH} ${BOUNDARY_VIEWBOX_HEIGHT}`}
        >
          <Path
            d={buildNeighborhoodSvgPath(geometry) ?? ''}
            fill="none"
            stroke={colors.text.primary}
            strokeWidth={2}
            strokeDasharray="6,4"
          />
        </Svg>
      )}
    </View>
  );
}

function ZonesMap({
  geometry,
  bounds,
}: {
  geometry: NeighborhoodGeometry;
  bounds: NeighborhoodBounds;
}): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [viewport, setViewport] = useState<ViewportBbox>(() => ({
    bounds,
    bboxParam: formatBboxParam(bounds),
  }));

  const territory = usePublicSettingsQuery().data?.territory;
  const zones = useViewportZones(viewport, true, territory?.zoneResolution);
  const ownedZones = useMyOwnedZonesQuery().data;
  const atRiskH3 = useMemo(
    () => new Set((ownedZones ?? []).filter((zone) => zone.isAtRisk).map((zone) => zone.h3)),
    [ownedZones],
  );

  // Without a connection MapLibre may wait and never report the failure (DEF-003)
  useEffect(() => {
    if (status !== 'loading') {
      return undefined;
    }
    const timer = setTimeout(() => setStatus('failed'), MAP_STYLE_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const limit = useMemo<GeoJSON.Feature>(
    () => ({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiPolygon',
        coordinates: geometry.coordinates as GeoJSON.Position[][][],
      },
    }),
    [geometry],
  );

  const { Map, Camera, GeoJSONSource, Layer } = loadMapLibreModule();
  return (
    <>
      <Map
        key={scheme}
        style={styles.map}
        androidView="texture"
        mapStyle={resolveMapStyle(scheme)}
        dragPan={false}
        touchZoom={false}
        doubleTapZoom={false}
        doubleTapHoldZoom={false}
        touchRotate={false}
        touchPitch={false}
        attribution={false}
        logo={false}
        compass={false}
        onRegionDidChange={(event) => {
          const visible = event.nativeEvent.bounds;
          setViewport({ bounds: visible, bboxParam: formatBboxParam(visible) });
        }}
        onDidFinishLoadingStyle={() => setStatus('ready')}
        onDidFinishLoadingMap={() => setStatus('ready')}
        onDidFailLoadingMap={() => setStatus('failed')}
      >
        <Camera initialViewState={{ bounds, padding: FRAME_PADDING }} />
        <ZonesLayer
          collection={zones.collection}
          bounds={zones.bounds}
          boundsList={zones.boundsList}
          zoneResolution={territory?.zoneResolution}
          conquestThreshold={territory?.conquestThreshold}
          atRiskH3={atRiskH3}
        />
        <GeoJSONSource id="terrun-neighborhood-limit" data={limit}>
          <Layer
            id="terrun-neighborhood-limit-border"
            type="line"
            paint={{
              'line-color': colors.background.primary,
              'line-width': 5,
              'line-opacity': opacity.strokeTerritory,
            }}
          />
          <Layer
            id="terrun-neighborhood-limit-line"
            type="line"
            paint={{
              'line-color': colors.text.primary,
              'line-width': 2.5,
              'line-dasharray': [3, 1.5],
            }}
          />
        </GeoJSONSource>
      </Map>
      {status === 'ready' ? null : (
        <View style={styles.cover}>
          {status === 'failed' ? (
            <Text style={styles.text}>{t('map.errors.styleLoadFailed')}</Text>
          ) : null}
        </View>
      )}
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    frame: { overflow: 'hidden', backgroundColor: colors.background.primary },
    map: { flex: 1 },
    cover: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
      backgroundColor: colors.background.primary,
    },
    text: { ...typography.scale.body, color: colors.text.secondary, textAlign: 'center' },
  });
}
