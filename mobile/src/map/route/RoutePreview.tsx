import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import type { ActivityRoute } from '@/api';
import { t } from '@/i18n';
import { isNativeMapLibreAvailable, loadMapLibreModule, resolveMapStyle } from '@/map/base';
import {
  radius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
  type ColorSchemeName,
} from '@/theme';

import { fitRoute, toRouteShape, type RouteFit } from './routeGeometry';

export const ROUTE_PREVIEW_HEIGHT = 180;
const FRAME_PADDING = 28;
const MARKER_RADIUS = 6;
/** The picture comes with its own credit at the bottom; it is cut off and ours goes instead. */
const CUT_MARGIN = 24;
/** Images kept while the app is open; the oldest is forgotten first. */
const MAX_IMAGES = 40;

/** A map image takes a moment to draw, and the same card mounts again when the list scrolls. */
const images = new Map<string, Promise<string>>();

function loadMapImage(fit: RouteFit, width: number, scheme: ColorSchemeName): Promise<string> {
  const key = [scheme, width, fit.zoom.toFixed(3), ...fit.center].join('|');
  const known = images.get(key);
  if (known) {
    return known;
  }
  const image = loadMapLibreModule().StaticMapImageManager.createImage({
    center: fit.center,
    zoom: fit.zoom,
    mapStyle: resolveMapStyle(scheme),
    width,
    height: ROUTE_PREVIEW_HEIGHT + CUT_MARGIN * 2,
    output: 'file',
    logo: false,
  });
  images.set(key, image);
  image.catch(() => images.delete(key));
  const [oldest] = images.keys();
  if (images.size > MAX_IMAGES && oldest !== undefined) {
    images.delete(oldest);
  }
  return image;
}

export type RoutePreviewProps = {
  route: ActivityRoute;
  testID?: string;
};

/**
 * Route of an activity in a list. The map is one picture instead of a live map, because a list can
 * have many. Without the picture (Expo Go, no connection) the line of the route is still there.
 */
export function RoutePreview({ route, testID }: RoutePreviewProps): React.JSX.Element | null {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [width, setWidth] = useState(0);
  const [image, setImage] = useState<string | null>(null);

  const fit = useMemo(() => {
    const shape = toRouteShape(route);
    return shape && width > 0
      ? fitRoute(shape, { width, height: ROUTE_PREVIEW_HEIGHT, padding: FRAME_PADDING })
      : null;
  }, [route, width]);

  useEffect(() => {
    setImage(null);
    if (!fit || !isNativeMapLibreAvailable()) {
      return;
    }
    let isCurrent = true;
    loadMapImage(fit, width, scheme).then(
      (uri) => {
        if (isCurrent) {
          setImage(uri);
        }
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [fit, width, scheme]);

  const handleLayout = (event: LayoutChangeEvent) =>
    setWidth(Math.round(event.nativeEvent.layout.width));

  const points = fit?.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const start = fit?.points[0];
  const end = fit?.points.at(-1);

  return (
    <View style={styles.frame} onLayout={handleLayout} testID={testID}>
      {image ? (
        <>
          <Image source={{ uri: image }} style={styles.image} fadeDuration={0} />
          <Text style={styles.attribution}>{t('map.attribution')}</Text>
        </>
      ) : null}
      {points && start && end ? (
        <Svg width={width} height={ROUTE_PREVIEW_HEIGHT} style={StyleSheet.absoluteFill}>
          <Polyline points={points} fill="none" stroke={colors.routeCasing} strokeWidth={6} />
          <Polyline
            points={points}
            fill="none"
            stroke={colors.route}
            strokeWidth={4}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle
            cx={start[0]}
            cy={start[1]}
            r={MARKER_RADIUS}
            fill={colors.background.primary}
            stroke={colors.route}
            strokeWidth={3}
          />
          <Circle
            cx={end[0]}
            cy={end[1]}
            r={MARKER_RADIUS}
            fill={colors.route}
            stroke={colors.text.primary}
            strokeWidth={3}
          />
        </Svg>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    frame: {
      height: ROUTE_PREVIEW_HEIGHT,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.background.primary,
    },
    image: { position: 'absolute', top: -CUT_MARGIN, bottom: -CUT_MARGIN, left: 0, right: 0 },
    attribution: {
      ...typography.scale.caption,
      position: 'absolute',
      right: spacing.sm,
      bottom: spacing.xs,
      color: colors.text.secondary,
    },
  });
}
