import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ActivityRoute } from '@/api';
import { t } from '@/i18n';
import {
  isNativeMapLibreAvailable,
  loadMapLibreModule,
  MAP_STYLE_LOAD_TIMEOUT_MS,
  resolveMapStyleUrl,
} from '@/map/base';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { toRouteShape } from './routeGeometry';

const MAP_HEIGHT = 220;
const LINE_WIDTH = 4;
const LINE_BORDER_WIDTH = 7;
const FRAME_PADDING = {
  top: spacing.xl,
  right: spacing.xl,
  bottom: spacing.xl,
  left: spacing.xl,
};

export type RouteMapProps = { route: ActivityRoute | undefined };

/**
 * Official route of an activity on the base map, for P-11 (CTZ-35) and P-09 (CTZ-34). It is a
 * still picture framed on the route: gestures are off so the page scrolls over it. The start is a
 * hollow dot and the end a filled one. Without the native map (Expo Go) it shows the number of
 * points, and if the base map does not load it says so.
 */
export function RouteMap({ route }: RouteMapProps): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const shape = useMemo(() => toRouteShape(route), [route]);
  const isMapAvailable = shape !== null && isNativeMapLibreAvailable();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  // Without a connection MapLibre may wait and never report the failure (DEF-003)
  useEffect(() => {
    if (!isMapAvailable || status !== 'loading') {
      return undefined;
    }
    const timer = setTimeout(() => setStatus('failed'), MAP_STYLE_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isMapAvailable, status]);

  const data = useMemo<GeoJSON.FeatureCollection | null>(() => {
    const start = shape?.coordinates[0];
    const end = shape?.coordinates[shape.coordinates.length - 1];
    if (!shape || !start || !end) {
      return null;
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { kind: 'line' },
          geometry: { type: 'LineString', coordinates: shape.coordinates },
        },
        {
          type: 'Feature',
          properties: { kind: 'start' },
          geometry: { type: 'Point', coordinates: start },
        },
        {
          type: 'Feature',
          properties: { kind: 'end' },
          geometry: { type: 'Point', coordinates: end },
        },
      ],
    };
  }, [shape]);

  if (!shape || !data) {
    return <Text style={styles.text}>{t('activities.detail.routeUnavailable')}</Text>;
  }

  if (!isMapAvailable) {
    return (
      <Text style={styles.text} testID="activity-route-summary">
        {t('activities.detail.routeSummary', { points: shape.coordinates.length })}
      </Text>
    );
  }

  const { Map, Camera, GeoJSONSource, Layer } = loadMapLibreModule();
  const lineLayout = { 'line-cap': 'round', 'line-join': 'round' } as const;

  return (
    <View style={styles.frame} testID="activity-route-map">
      <View
        style={styles.map}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('activities.detail.routeMapLabel')}
      >
        <Map
          style={styles.map}
          androidView="texture"
          mapStyle={resolveMapStyleUrl(scheme)}
          dragPan={false}
          touchZoom={false}
          doubleTapZoom={false}
          doubleTapHoldZoom={false}
          touchRotate={false}
          touchPitch={false}
          attribution
          logo={false}
          compass={false}
          onDidFinishLoadingStyle={() => setStatus('ready')}
          onDidFinishLoadingMap={() => setStatus('ready')}
          onDidFailLoadingMap={() => setStatus('failed')}
        >
          <Camera initialViewState={{ bounds: shape.bounds, padding: FRAME_PADDING }} />
          <GeoJSONSource id="terrun-activity-route" data={data}>
            <Layer
              id="terrun-activity-route-border"
              type="line"
              filter={['==', ['get', 'kind'], 'line']}
              layout={lineLayout}
              paint={{ 'line-color': colors.background.primary, 'line-width': LINE_BORDER_WIDTH }}
            />
            <Layer
              id="terrun-activity-route-line"
              type="line"
              filter={['==', ['get', 'kind'], 'line']}
              layout={lineLayout}
              paint={{ 'line-color': colors.brand.primary, 'line-width': LINE_WIDTH }}
            />
            <Layer
              id="terrun-activity-route-end"
              type="circle"
              filter={['==', ['get', 'kind'], 'end']}
              paint={{
                'circle-radius': 7,
                'circle-color': colors.brand.primary,
                'circle-stroke-width': 3,
                'circle-stroke-color': colors.text.primary,
              }}
            />
            <Layer
              id="terrun-activity-route-start"
              type="circle"
              filter={['==', ['get', 'kind'], 'start']}
              paint={{
                'circle-radius': 5,
                'circle-color': colors.background.primary,
                'circle-stroke-width': 3,
                'circle-stroke-color': colors.text.primary,
              }}
            />
          </GeoJSONSource>
        </Map>
      </View>
      {status === 'ready' ? null : (
        <View style={styles.cover} testID={`activity-route-map-${status}`}>
          {status === 'failed' ? (
            <Text style={styles.text}>{t('map.errors.styleLoadFailed')}</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    frame: {
      height: MAP_HEIGHT,
      borderRadius: radius.card,
      overflow: 'hidden',
      backgroundColor: colors.background.primary,
    },
    map: { flex: 1 },
    cover: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
      backgroundColor: colors.background.primary,
    },
    text: { ...typography.scale.body, color: colors.text.secondary },
  });
}
