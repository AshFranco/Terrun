import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { LngLatBounds, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import React, { useCallback, useMemo } from 'react';
import type { ImageRequireSource, NativeSyntheticEvent } from 'react-native';

import type { ZoneFeatureCollection, ZoneStatus } from '@/api';
import { loadMapLibreModule } from '@/map/base';
import { opacity, useTheme, type ColorPalette, type ColorSchemeName } from '@/theme';

import { buildOwnedZoneDecorations, extractPressedZoneH3, toZonesGeoJson } from './zoneMapData';
import {
  IN_PROGRESS_DASH_PX,
  OWNED_INNER_LINE_WIDTH,
  ZONE_LINE_WIDTH,
  zoneFill,
  zoneLine,
} from './zoneMapStyle';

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

/**
 * MapLibre multiplies `line-dasharray` by `line-width`. Dividing the D-69 7 px dash / 5 px gap by
 * the width keeps the rendered dash pattern at the exact 7/5 px design proportions.
 */
const IN_PROGRESS_DASH_ARRAY: [number, number] = [
  IN_PROGRESS_DASH_PX[0] / ZONE_LINE_WIDTH.in_progress,
  IN_PROGRESS_DASH_PX[1] / ZONE_LINE_WIDTH.in_progress,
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
  ZONE_LINE_WIDTH.conquered,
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

/** Paints built from the measures the legend also uses (`zoneMapStyle`). */
function fillPaint(status: ZoneStatus, colors: ColorPalette) {
  const fill = zoneFill(status, colors);
  return { 'fill-color': fill.color, 'fill-opacity': fill.opacity };
}

function linePaint(status: ZoneStatus, colors: ColorPalette) {
  const line = zoneLine(status, colors);
  return { 'line-color': line.color, 'line-width': line.width, 'line-opacity': line.opacity };
}

export type ZonesLayerProps = {
  collection: ZoneFeatureCollection | undefined;
  /** Visible bounds for a `200 OK` response, used to fill missing untouched H3 cells as `free`. */
  bounds?: LngLatBounds | null;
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
 * These are the street-level values: the `*_BY_ZOOM` curves adapt conquered and owned zones
 * to the city zoom.
 */
export function ZonesLayer({
  collection,
  bounds = null,
  zoneResolution,
  selectedH3 = null,
  onSelectZone,
}: ZonesLayerProps): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { GeoJSONSource, Images, Layer } = loadMapLibreModule();

  const zonesGeoJson = useMemo(
    () => toZonesGeoJson(collection, { bounds, resolution: zoneResolution }),
    [bounds, collection, zoneResolution],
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
          paint={fillPaint('free', colors)}
        />
        <Layer
          id="terrun-zones-fill-progress"
          type="fill"
          filter={['==', ['get', 'status'], 'in_progress']}
          paint={fillPaint('in_progress', colors)}
        />
        <Layer
          id="terrun-zones-fill-conquered"
          type="fill"
          filter={['==', ['get', 'status'], 'conquered']}
          paint={fillPaint('conquered', colors)}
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
            ...fillPaint('owned_by_me', colors),
            'fill-opacity': OWNED_ZONE_FILL_OPACITY_BY_ZOOM,
          }}
        />
        <Layer
          id="terrun-zones-fill-other"
          type="fill"
          filter={['==', ['get', 'status'], 'owned_by_other']}
          paint={fillPaint('owned_by_other', colors)}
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
          paint={linePaint('free', colors)}
        />
        <Layer
          id="terrun-zones-outline-progress"
          type="line"
          filter={['==', ['get', 'status'], 'in_progress']}
          paint={{
            ...linePaint('in_progress', colors),
            'line-dasharray': IN_PROGRESS_DASH_ARRAY,
          }}
        />
        <Layer
          id="terrun-zones-outline-conquered"
          type="line"
          filter={['==', ['get', 'status'], 'conquered']}
          paint={{
            ...linePaint('conquered', colors),
            'line-width': CONQUERED_ZONE_LINE_WIDTH_BY_ZOOM,
          }}
        />
        <Layer
          id="terrun-zones-outline-other"
          type="line"
          filter={['==', ['get', 'status'], 'owned_by_other']}
          paint={linePaint('owned_by_other', colors)}
        />
        <Layer
          id="terrun-zones-outline-owned"
          type="line"
          filter={['==', ['get', 'status'], 'owned_by_me']}
          paint={linePaint('owned_by_me', colors)}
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
            'line-width': OWNED_INNER_LINE_WIDTH,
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
