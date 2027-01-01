import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { LngLatBounds, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import React, { useCallback, useMemo } from 'react';
import type { ImageRequireSource, NativeSyntheticEvent } from 'react-native';

import type { ZoneFeatureCollection } from '@/api';
import { loadMapLibreModule } from '@/map/base';
import { motion, opacity, useTheme, type ColorSchemeName } from '@/theme';

import { buildOwnedZoneDecorations, extractPressedZoneH3, toZonesGeoJson } from './zoneMapData';

/* eslint-disable @typescript-eslint/no-require-imports */
const ZONE_PATTERN_ASSETS: Record<
  ColorSchemeName,
  { dots: ImageRequireSource; stripes: ImageRequireSource; clock: ImageRequireSource }
> = {
  dark: {
    dots: require('../../../assets/map/zone-dots-dark.png') as ImageRequireSource,
    stripes: require('../../../assets/map/zone-stripes-dark.png') as ImageRequireSource,
    clock: require('../../../assets/map/zone-clock-dark.png') as ImageRequireSource,
  },
  light: {
    dots: require('../../../assets/map/zone-dots-light.png') as ImageRequireSource,
    stripes: require('../../../assets/map/zone-stripes-light.png') as ImageRequireSource,
    clock: require('../../../assets/map/zone-clock-light.png') as ImageRequireSource,
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */

const PATTERN_DOTS_ID = 'terrun-zone-dots';
const PATTERN_STRIPES_ID = 'terrun-zone-stripes';
const ICON_CLOCK_ID = 'terrun-zone-clock';

/** Line width (px) for `in_progress` dashed outlines (D-69). */
const IN_PROGRESS_LINE_WIDTH = 2.6;

/**
 * MapLibre multiplies `line-dasharray` by `line-width`. Dividing the D-69 7 px dash / 5 px gap
 * by `2.6` keeps the rendered dash pattern at the exact 7/5 px design proportions.
 */
const IN_PROGRESS_DASH_ARRAY: [number, number] = [
  7 / IN_PROGRESS_LINE_WIDTH,
  5 / IN_PROGRESS_LINE_WIDTH,
];

/**
 * Zoom-adaptive GPU curves for untouched `free` H3 cells (`CTZ-43`, `D-69`):
 * - Eliminates the flat gray veil/cloth at city overview (`zoom <= 14`: `0` fill, thinner strokes
 *   whose contrast with the dark map stays near 3 at `zoom 13`) while smoothly reaching the exact
 *   `D-69` street-level design tokens (`1.2 px`, `strokeZoneFree = 0.6`, `fillZoneFree = 0.08`) at
 *   `zoom >= 15.5–16` (`radius ~42 pt`).
 */
export const FREE_ZONE_FILL_OPACITY_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  12,
  0,
  14,
  0,
  16,
  opacity.fillZoneFree,
];

export const FREE_ZONE_LINE_WIDTH_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11.5,
  0.5,
  13.5,
  0.8,
  16,
  1.2,
];

export const FREE_ZONE_LINE_OPACITY_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11.5,
  0.35,
  13.5,
  0.45,
  15.5,
  opacity.strokeZoneFree,
];

/**
 * Curves that tell `owned_by_me` from `conquered` at city zoom (`CTZ-54`, `RF-19`). Both are green,
 * and below `zoom ~14` the hexagons are too small for the dots, the inner border and the clock to
 * read. From afar, owned zones are solid with a thick border and conquered ones stay light with a
 * thin border. At street level (`zoom >= 14.5`) both keep the exact `D-69` values.
 */
export const CONQUERED_ZONE_LINE_WIDTH_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11.5,
  0.8,
  13,
  1.4,
  14.5,
  2.6,
];

export const OWNED_ZONE_FILL_OPACITY_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11.5,
  0.75,
  13,
  0.6,
  14.5,
  opacity.fillZoneOwned,
];

/** The inner border would merge with the outer one while the hexagon is small. */
export const OWNED_ZONE_INNER_LINE_OPACITY_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  12.5,
  0,
  13.5,
  opacity.strokeZoneOwned,
];

/** The clock is a fixed-size icon: it shows only once it fits inside the hexagon. */
export const OWNED_ZONE_CLOCK_SIZE_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  12.5,
  0.5,
  14,
  0.85,
];

export const OWNED_ZONE_CLOCK_OPACITY_BY_ZOOM: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  12.5,
  0,
  13,
  1,
];

const LAYER_FADE_TRANSITION = { duration: motion.base, delay: 0 } as const;

export type ZonesLayerProps = {
  collection: ZoneFeatureCollection | undefined;
  /** Primary confirmed bounds for a `200 OK` response, used to fill untouched H3 cells as `free`. */
  bounds?: LngLatBounds | null;
  /** Optional list of recent confirmed sector bounds retained across pans (newest first). */
  boundsList?: readonly LngLatBounds[];
  /** H3 zone resolution from `/settings/public` (defaults to `9`). */
  zoneResolution?: number;
  /** Optional currently selected H3 zone to highlight with a high-contrast halo (`D-69`). */
  selectedH3?: string | null;
  /** Invoked with a validated lowercase 15-hex H3 index when the runner taps a zone polygon. */
  onSelectZone?: (h3: string) => void;
};

/**
 * Interactive H3 territory layer for `P-07` (`CTZ-43`, `RF-19`, `D-52`, `D-62`, `D-69`).
 *
 * Every state combines color and a distinct visual pattern or stroke so no state relies on color
 * alone:
 * - `free`: thin outline (1.2 @ 60 %) + faint fill (8 %).
 * - `in_progress`: dashed outline (`[7, 5]`, 2.6) + elevated surface fill (85 %).
 * - `conquered`: own green fill (24 %) + dots pattern + outline (2.6).
 * - `owned_by_me`: own green fill (30 %) + outer border (3 @ 100 %) + inner border (1.6) + clock.
 * - `owned_by_other`: other violet fill (22 %) + 45° diagonal stripes + outline (2.6).
 *
 * These are the street-level values: the `*_BY_ZOOM` curves adapt free, conquered and owned zones
 * to the city zoom.
 */
export function ZonesLayer({
  collection,
  bounds = null,
  boundsList,
  zoneResolution,
  selectedH3 = null,
  onSelectZone,
}: ZonesLayerProps): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { GeoJSONSource, Images, Layer } = loadMapLibreModule();

  const zonesGeoJson = useMemo(
    () => toZonesGeoJson(collection, { bounds, boundsList, resolution: zoneResolution }),
    [bounds, boundsList, collection, zoneResolution],
  );
  const { innerBorders, clockPoints } = useMemo(
    () => buildOwnedZoneDecorations(collection),
    [collection],
  );

  const mapImages = useMemo(() => {
    const assets = ZONE_PATTERN_ASSETS[scheme];
    return {
      [`${PATTERN_DOTS_ID}-${scheme}`]: assets.dots,
      [`${PATTERN_STRIPES_ID}-${scheme}`]: assets.stripes,
      [`${ICON_CLOCK_ID}-${scheme}`]: assets.clock,
    };
  }, [scheme]);

  const dotsImageName = `${PATTERN_DOTS_ID}-${scheme}`;
  const stripesImageName = `${PATTERN_STRIPES_ID}-${scheme}`;
  const clockImageName = `${ICON_CLOCK_ID}-${scheme}`;

  const handleSourcePress = useCallback(
    (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
      if (!onSelectZone) {
        return;
      }

      const h3 = extractPressedZoneH3(event.nativeEvent?.features);
      if (h3) {
        onSelectZone(h3);
      }
    },
    [onSelectZone],
  );

  return (
    <>
      <Images images={mapImages} />

      <GeoJSONSource
        id="terrun-zones-source"
        data={zonesGeoJson}
        onPress={handleSourcePress}
        testID="zones-geojson-source"
      >
        {/* Base fills by status (zero new colors — strictly `tokens.ts`, D-52 / D-69) */}
        <Layer
          id="terrun-zones-fill-free"
          type="fill"
          filter={['==', ['get', 'status'], 'free']}
          paint={{
            'fill-color': colors.territory.free,
            'fill-opacity': FREE_ZONE_FILL_OPACITY_BY_ZOOM,
            'fill-opacity-transition': LAYER_FADE_TRANSITION,
          }}
        />
        <Layer
          id="terrun-zones-fill-progress"
          type="fill"
          filter={['==', ['get', 'status'], 'in_progress']}
          paint={{
            'fill-color': colors.background.elevated,
            'fill-opacity': opacity.fillZoneProgress,
            'fill-opacity-transition': LAYER_FADE_TRANSITION,
          }}
        />
        <Layer
          id="terrun-zones-fill-conquered"
          type="fill"
          filter={['==', ['get', 'status'], 'conquered']}
          paint={{
            'fill-color': colors.territory.own,
            'fill-opacity': opacity.fillTerritory,
            'fill-opacity-transition': LAYER_FADE_TRANSITION,
          }}
        />
        <Layer
          id="terrun-zones-pattern-conquered"
          type="fill"
          filter={['==', ['get', 'status'], 'conquered']}
          paint={{
            'fill-pattern': dotsImageName,
          }}
        />
        <Layer
          id="terrun-zones-fill-owned"
          type="fill"
          filter={['==', ['get', 'status'], 'owned_by_me']}
          paint={{
            'fill-color': colors.territory.own,
            'fill-opacity': OWNED_ZONE_FILL_OPACITY_BY_ZOOM,
            'fill-opacity-transition': LAYER_FADE_TRANSITION,
          }}
        />
        <Layer
          id="terrun-zones-fill-other"
          type="fill"
          filter={['==', ['get', 'status'], 'owned_by_other']}
          paint={{
            'fill-color': colors.territory.other,
            'fill-opacity': opacity.fillZoneOther,
            'fill-opacity-transition': LAYER_FADE_TRANSITION,
          }}
        />
        <Layer
          id="terrun-zones-pattern-other"
          type="fill"
          filter={['==', ['get', 'status'], 'owned_by_other']}
          paint={{
            'fill-pattern': stripesImageName,
          }}
        />

        {/* Outlines by status (D-62 / D-69) */}
        <Layer
          id="terrun-zones-outline-free"
          type="line"
          filter={['==', ['get', 'status'], 'free']}
          paint={{
            'line-color': colors.territory.free,
            'line-width': FREE_ZONE_LINE_WIDTH_BY_ZOOM,
            'line-opacity': FREE_ZONE_LINE_OPACITY_BY_ZOOM,
            'line-opacity-transition': LAYER_FADE_TRANSITION,
          }}
        />
        <Layer
          id="terrun-zones-outline-progress"
          type="line"
          filter={['==', ['get', 'status'], 'in_progress']}
          paint={{
            'line-color': colors.territory.progress,
            'line-width': IN_PROGRESS_LINE_WIDTH,
            'line-dasharray': IN_PROGRESS_DASH_ARRAY,
            'line-opacity': opacity.strokeTerritory,
          }}
        />
        <Layer
          id="terrun-zones-outline-conquered"
          type="line"
          filter={['==', ['get', 'status'], 'conquered']}
          paint={{
            'line-color': colors.territory.own,
            'line-width': CONQUERED_ZONE_LINE_WIDTH_BY_ZOOM,
            'line-opacity': opacity.strokeTerritory,
          }}
        />
        <Layer
          id="terrun-zones-outline-other"
          type="line"
          filter={['==', ['get', 'status'], 'owned_by_other']}
          paint={{
            'line-color': colors.territory.other,
            'line-width': 2.6,
            'line-opacity': opacity.strokeTerritory,
          }}
        />
        <Layer
          id="terrun-zones-outline-owned"
          type="line"
          filter={['==', ['get', 'status'], 'owned_by_me']}
          paint={{
            'line-color': colors.territory.own,
            'line-width': 3,
            'line-opacity': opacity.strokeZoneOwned,
          }}
        />

        {/* High-contrast selection halo without replacing the zone's D-62 pattern (D-69) */}
        {selectedH3 ? (
          <Layer
            id="terrun-zones-selected-halo"
            type="line"
            filter={['==', ['get', 'h3'], selectedH3.toLowerCase()]}
            paint={{
              'line-color': colors.text.primary,
              'line-width': 4,
              'line-opacity': opacity.strokeZoneOwned,
            }}
          />
        ) : null}
      </GeoJSONSource>

      {/* D-62 double inner border for `owned_by_me` hexagons */}
      <GeoJSONSource
        id="terrun-zones-owned-inner-source"
        data={innerBorders}
        testID="zones-owned-inner-source"
      >
        <Layer
          id="terrun-zones-owned-inner-outline"
          type="line"
          paint={{
            'line-color': colors.territory.own,
            'line-width': 1.6,
            'line-opacity': OWNED_ZONE_INNER_LINE_OPACITY_BY_ZOOM,
          }}
        />
      </GeoJSONSource>

      {/* D-62 clock badge for `owned_by_me` hexagons */}
      <GeoJSONSource
        id="terrun-zones-owned-clock-source"
        data={clockPoints}
        testID="zones-owned-clock-source"
      >
        <Layer
          id="terrun-zones-owned-clock-symbol"
          type="symbol"
          layout={{
            'icon-image': clockImageName,
            'icon-size': OWNED_ZONE_CLOCK_SIZE_BY_ZOOM,
            'icon-allow-overlap': true,
          }}
          paint={{ 'icon-opacity': OWNED_ZONE_CLOCK_OPACITY_BY_ZOOM }}
        />
      </GeoJSONSource>
    </>
  );
}
