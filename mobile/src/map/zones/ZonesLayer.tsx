import type {
  ExpressionSpecification,
  FilterSpecification,
} from '@maplibre/maplibre-gl-style-spec';
import type { LngLatBounds, PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import React, { useCallback, useMemo } from 'react';
import type { ImageRequireSource, NativeSyntheticEvent } from 'react-native';

import type { ZoneFeatureCollection } from '@/api';
import { MAP_LAYER_ANCHORS, hasTerrunMapStyle, loadMapLibreModule } from '@/map/base';
import { motion, opacity, useTheme, type ColorPalette, type ColorSchemeName } from '@/theme';

import { useZoneReveal } from './useZoneReveal';
import { extractPressedZoneH3, toZonesGeoJson } from './zoneMapData';
import { buildZoneShapes, revealWave, type ZoneShapeState } from './zoneShapes';

/* eslint-disable @typescript-eslint/no-require-imports */
const ZONE_PATTERN_ASSETS: Record<
  ColorSchemeName,
  {
    dots: ImageRequireSource;
    stripes: ImageRequireSource;
    owned: ImageRequireSource;
    atRisk: ImageRequireSource;
  }
> = {
  dark: {
    dots: require('../../../assets/map/zone-dots-dark.png') as ImageRequireSource,
    stripes: require('../../../assets/map/zone-stripes-dark.png') as ImageRequireSource,
    owned: require('../../../assets/map/zone-badge-owned-dark.png') as ImageRequireSource,
    atRisk: require('../../../assets/map/zone-badge-at-risk-dark.png') as ImageRequireSource,
  },
  light: {
    dots: require('../../../assets/map/zone-dots-light.png') as ImageRequireSource,
    stripes: require('../../../assets/map/zone-stripes-light.png') as ImageRequireSource,
    owned: require('../../../assets/map/zone-badge-owned-light.png') as ImageRequireSource,
    atRisk: require('../../../assets/map/zone-badge-at-risk-light.png') as ImageRequireSource,
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */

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

const LAYER_FADE_TRANSITION = { duration: motion.base, delay: 0 } as const;

function byZoom(...stops: (number | ExpressionSpecification)[]): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as ExpressionSpecification;
}

/**
 * City and street views cross over between these zooms. From afar, each group of zones is one
 * solid figure above the streets; up close, the streets go above the zones.
 */
const AFAR_ZOOM = 12.55;
const NEAR_ZOOM = 13.05;
const near = (value: number) => byZoom(AFAR_ZOOM, value / 2, NEAR_ZOOM, value);
const afar = (value: number) => byZoom(AFAR_ZOOM, value, NEAR_ZOOM, 0);

/** The badge images are drawn at three times their size, so they stay sharp. */
const BADGE_SCALE = 1 / 3;
const BADGE_SIZE_BY_ZOOM = byZoom(
  12,
  0.4 * BADGE_SCALE,
  13,
  0.5 * BADGE_SCALE,
  14.5,
  0.8 * BADGE_SCALE,
  16,
  1.15 * BADGE_SCALE,
);
/** From this zoom every zone has its badge; before, one per group. */
const ALL_BADGES_ZOOM = 15.2;

type StateStyle = {
  state: ZoneShapeState;
  color: string;
  fill: number;
  line: readonly [near: number, close: number];
  /** From afar: own zones are solid with a thick border, conquered ones stay light and thin. */
  afar: { fill: number; width: number; line: number };
  pattern?: 'dots' | 'stripes';
};

function stateStyles({ territory }: ColorPalette): readonly StateStyle[] {
  return [
    {
      state: 'owned_by_other',
      color: territory.other,
      fill: opacity.fillZoneOther,
      line: [1.7, 2.6],
      afar: { fill: 0.23, width: 1.5, line: 0.7 },
      pattern: 'stripes',
    },
    {
      state: 'conquered',
      color: territory.own,
      fill: opacity.fillTerritory,
      line: [1.3, 2],
      afar: { fill: 0.19, width: 1.5, line: 0.7 },
      pattern: 'dots',
    },
    {
      state: 'owned_by_me',
      color: territory.own,
      fill: opacity.fillZoneOwned,
      line: [1.7, 2.6],
      afar: { fill: 0.38, width: 3.4, line: 1 },
    },
    {
      state: 'at_risk',
      color: territory.own,
      fill: opacity.fillZoneAtRisk,
      line: [1.3, 2],
      afar: { fill: 0.1, width: 2, line: 1 },
    },
  ];
}

const NO_ZONES: ReadonlySet<string> = new Set();

export type ZonesLayerProps = {
  collection: ZoneFeatureCollection | undefined;
  /** Primary confirmed bounds for a `200 OK` response, used to fill untouched H3 cells as `free`. */
  bounds?: LngLatBounds | null;
  /** Optional list of recent confirmed sector bounds retained across pans (newest first). */
  boundsList?: readonly LngLatBounds[];
  /** H3 zone resolution from `/settings/public` (defaults to `9`). */
  zoneResolution?: number;
  /** Cells needed to conquer a zone, from `/settings/public`: the mark of the progress ring. */
  conquestThreshold?: number;
  /** My zones that `GET /me/owned-zones` marks as at risk. */
  atRiskH3?: ReadonlySet<string>;
  /** Optional currently selected H3 zone to highlight with a high-contrast halo (`D-69`). */
  selectedH3?: string | null;
  /** Invoked with a validated lowercase 15-hex H3 index when the runner taps a zone polygon. */
  onSelectZone?: (h3: string) => void;
};

/**
 * Interactive H3 territory layer for `P-07` (`RF-19`, `D-62`, redesign of `D-69`).
 *
 * Neighboring zones in the same state are one figure, under the streets and cut by the water.
 * Every state has two signals, never color alone:
 * - `free`: thin outline.
 * - `in_progress`: dashed outline, green fill that grows and a ring with the visited cells.
 * - `conquered`: dots, without badge.
 * - `owned_by_me`: solid, inner border and clock. At risk: almost empty, cut border and warning.
 * - `owned_by_other`: violet stripes; an inner green border if I conquered it too.
 */
export function ZonesLayer({
  collection,
  bounds = null,
  boundsList,
  zoneResolution,
  conquestThreshold,
  atRiskH3 = NO_ZONES,
  selectedH3 = null,
  onSelectZone,
}: ZonesLayerProps): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { GeoJSONSource, Images, Layer } = loadMapLibreModule();
  const { wave, revealFrom } = useZoneReveal(bounds);

  const zonesGeoJson = useMemo(() => {
    const zones = toZonesGeoJson(collection, { bounds, boundsList, resolution: zoneResolution });
    return {
      ...zones,
      features: zones.features.map((feature) => ({
        ...feature,
        properties: {
          ...feature.properties,
          state:
            feature.properties.status === 'owned_by_me' && atRiskH3.has(feature.properties.h3)
              ? 'at_risk'
              : feature.properties.status,
          wave: revealWave(feature.geometry.coordinates[0]![0]!, revealFrom),
        },
      })),
    };
  }, [atRiskH3, bounds, boundsList, collection, revealFrom, zoneResolution]);
  const shapes = useMemo(
    () => buildZoneShapes(collection, { atRisk: atRiskH3, conquestThreshold, revealFrom }),
    [atRiskH3, collection, conquestThreshold, revealFrom],
  );

  const images = useMemo(() => {
    const assets = ZONE_PATTERN_ASSETS[scheme];
    return Object.fromEntries(
      Object.entries(assets).map(([name, source]) => [`terrun-zone-${name}-${scheme}`, source]),
    );
  }, [scheme]);
  const image = (name: 'dots' | 'stripes' | 'owned' | 'atRisk') => `terrun-zone-${name}-${scheme}`;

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

  // Other map styles do not have these layers, and there the zones go on top of everything.
  const hasAnchors = hasTerrunMapStyle(scheme);
  const underStreets = hasAnchors ? { beforeId: MAP_LAYER_ANCHORS.zoneFills } : {};
  const underWater = hasAnchors ? { beforeId: MAP_LAYER_ANCHORS.zoneBorders } : {};
  const underNames = hasAnchors ? { beforeId: MAP_LAYER_ANCHORS.zonesFromAfar } : {};

  const shown = (state: ZoneShapeState | 'free' | 'in_progress'): FilterSpecification => {
    const matches: ExpressionSpecification = ['==', ['get', 'state'], state];
    return wave === null ? matches : ['all', matches, ['<=', ['get', 'wave'], wave]];
  };
  const isRevealed = wave === null;
  const states = stateStyles(colors);

  return (
    <>
      <Images images={images} />

      <GeoJSONSource
        id="terrun-zones-source"
        data={zonesGeoJson}
        onPress={handleSourcePress}
        testID="zones-geojson-source"
      >
        <Layer
          id="terrun-zones-fill-free"
          type="fill"
          filter={shown('free')}
          paint={{
            'fill-color': colors.territory.free,
            'fill-opacity': FREE_ZONE_FILL_OPACITY_BY_ZOOM,
            'fill-opacity-transition': LAYER_FADE_TRANSITION,
          }}
          {...underStreets}
        />
        <Layer
          id="terrun-zones-fill-in_progress"
          type="fill"
          filter={shown('in_progress')}
          paint={{
            'fill-color': colors.background.elevated,
            'fill-opacity': near(opacity.fillZoneProgress),
          }}
          {...underStreets}
        />
        {states.map(({ state, color, fill }) => (
          <Layer
            key={state}
            id={`terrun-zones-fill-${state}`}
            type="fill"
            filter={shown(state)}
            // Without antialias there is no double line between neighbors.
            paint={{ 'fill-color': color, 'fill-opacity': near(fill), 'fill-antialias': false }}
            {...underStreets}
          />
        ))}
        {states.flatMap(({ state, pattern }) =>
          pattern
            ? [
                <Layer
                  key={state}
                  id={`terrun-zones-pattern-${state}`}
                  type="fill"
                  filter={shown(state)}
                  paint={{
                    'fill-pattern': image(pattern),
                    'fill-opacity': near(opacity.patternZone),
                  }}
                  {...underStreets}
                />,
              ]
            : [],
        )}

        <Layer
          id="terrun-zones-outline-free"
          type="line"
          filter={shown('free')}
          paint={{
            'line-color': colors.territory.free,
            'line-width': FREE_ZONE_LINE_WIDTH_BY_ZOOM,
            'line-opacity': FREE_ZONE_LINE_OPACITY_BY_ZOOM,
            'line-opacity-transition': LAYER_FADE_TRANSITION,
          }}
          {...underWater}
        />
        <Layer
          id="terrun-zones-outline-in_progress"
          type="line"
          filter={shown('in_progress')}
          paint={{
            'line-color': colors.territory.progress,
            'line-width': 1.5,
            'line-dasharray': [4, 4],
            'line-opacity': near(opacity.strokeTerritory),
          }}
          {...underWater}
        />
        {/* Thin line between the zones of a group: each one can still be told apart. */}
        {states.map(({ state, color }) => (
          <Layer
            key={state}
            id={`terrun-zones-seam-${state}`}
            type="line"
            filter={shown(state)}
            paint={{
              'line-color': color,
              'line-width': 0.8,
              'line-opacity': byZoom(AFAR_ZOOM, 0, NEAR_ZOOM, opacity.seamZone),
            }}
            {...underWater}
          />
        ))}

        {/* High-contrast selection halo without replacing the zone's D-62 pattern (D-69). Always
            present: `GeoJSONSource` clones its children and does not accept an empty one. */}
        <Layer
          id="terrun-zones-selected-halo"
          type="line"
          filter={['==', ['get', 'h3'], selectedH3?.toLowerCase() ?? '']}
          paint={{
            'line-color': colors.text.primary,
            'line-width': 4,
            'line-opacity': opacity.strokeZoneOwned,
          }}
        />
      </GeoJSONSource>

      <GeoJSONSource id="terrun-zones-progress-source" data={shapes.progressFill}>
        <Layer
          id="terrun-zones-progress-fill"
          type="fill"
          layout={{ visibility: isRevealed ? 'visible' : 'none' }}
          paint={{
            'fill-color': colors.territory.own,
            'fill-opacity': near(opacity.fillZoneLevel),
          }}
          {...underStreets}
        />
      </GeoJSONSource>

      <GeoJSONSource id="terrun-zones-inner-source" data={shapes.innerBorders}>
        <Layer
          id="terrun-zones-inner-owned"
          type="line"
          filter={['==', ['get', 'kind'], 'owned']}
          layout={{ visibility: isRevealed ? 'visible' : 'none' }}
          paint={{
            'line-color': colors.territory.own,
            'line-width': byZoom(13, 0.6, 16, 1.6),
            'line-opacity': byZoom(AFAR_ZOOM, 0, NEAR_ZOOM, 0.8),
          }}
          {...underStreets}
        />
        <Layer
          id="terrun-zones-inner-conquered"
          type="line"
          filter={['==', ['get', 'kind'], 'conquered_by_me']}
          layout={{ visibility: isRevealed ? 'visible' : 'none' }}
          paint={{
            'line-color': colors.territory.own,
            'line-width': byZoom(13, 1, 16, 2.6),
            'line-opacity': byZoom(AFAR_ZOOM, 0, NEAR_ZOOM, 1),
          }}
          {...underStreets}
        />
      </GeoJSONSource>

      <GeoJSONSource id="terrun-zones-joined-source" data={shapes.joined}>
        {states.map(({ state, color, line }) => (
          <Layer
            key={state}
            id={`terrun-zones-outline-${state}`}
            type="line"
            filter={shown(state)}
            layout={{ 'line-join': 'round' }}
            paint={{
              'line-color': color,
              'line-width': byZoom(13, line[0], 16, line[1]),
              'line-opacity': near(1),
              ...(state === 'at_risk' ? { 'line-dasharray': [6, 3] } : {}),
            }}
            {...underWater}
          />
        ))}
        {states.map(({ state, color, afar: far }) => (
          <Layer
            key={state}
            id={`terrun-zones-afar-fill-${state}`}
            type="fill"
            maxzoom={NEAR_ZOOM}
            filter={shown(state)}
            paint={{ 'fill-color': color, 'fill-opacity': afar(far.fill) }}
            {...underNames}
          />
        ))}
        {states.map(({ state, color, afar: far }) => (
          <Layer
            key={state}
            id={`terrun-zones-afar-outline-${state}`}
            type="line"
            maxzoom={NEAR_ZOOM}
            filter={shown(state)}
            layout={{ 'line-join': 'round' }}
            paint={{
              'line-color': color,
              'line-width': far.width,
              'line-opacity': afar(far.line),
              ...(state === 'at_risk' ? { 'line-dasharray': [3, 2] } : {}),
            }}
            {...underNames}
          />
        ))}
      </GeoJSONSource>

      <GeoJSONSource id="terrun-zones-ring-source" data={shapes.progressRing}>
        <Layer
          id="terrun-zones-ring-casing"
          type="line"
          minzoom={NEAR_ZOOM}
          layout={{ visibility: isRevealed ? 'visible' : 'none' }}
          paint={{ 'line-color': colors.routeCasing, 'line-width': byZoom(13, 3.4, 16, 10) }}
        />
        <Layer
          id="terrun-zones-ring"
          type="line"
          minzoom={NEAR_ZOOM}
          layout={{ visibility: isRevealed ? 'visible' : 'none' }}
          paint={{
            'line-color': [
              'match',
              ['get', 'part'],
              'done',
              colors.territory.own,
              'goal',
              colors.text.primary,
              colors.border.strong,
            ],
            'line-width': byZoom(13, 1.4, 16, 4.4),
          }}
        />
      </GeoJSONSource>

      <GeoJSONSource id="terrun-zones-badges-source" data={shapes.badges}>
        {[true, false].map((isLead) => (
          <Layer
            key={String(isLead)}
            id={isLead ? 'terrun-zones-badges-lead' : 'terrun-zones-badges-rest'}
            type="symbol"
            minzoom={isLead ? 0 : ALL_BADGES_ZOOM}
            filter={['==', ['get', 'isLead'], isLead]}
            layout={{
              visibility: isRevealed ? 'visible' : 'none',
              'icon-image': ['match', ['get', 'state'], 'at_risk', image('atRisk'), image('owned')],
              'icon-size': BADGE_SIZE_BY_ZOOM,
              'icon-allow-overlap': true,
            }}
          />
        ))}
      </GeoJSONSource>
    </>
  );
}
