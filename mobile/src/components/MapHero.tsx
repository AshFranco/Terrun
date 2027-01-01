import React from 'react';
import {
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageRequireSource,
} from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { opacity, useTheme } from '@/theme';

/** `next` is the zone to go for: outline in the accent color. */
type HeroCellKind = 'done' | 'joined' | 'next';

/** Hexagon in axial coordinates from the origin of the drawing. */
export type HeroCell = readonly [q: number, r: number, kind: HeroCellKind];

export type HeroDrawing = {
  /** Height of the drawing, in dp of a 390 wide screen. */
  height: number;
  /** How much of the map is cut at the top. */
  mapOffset: number;
  /** Width of the map image; the drawing is always 390. */
  mapWidth?: number;
  cells: readonly HeroCell[];
  cellRadius?: number;
  /** Center of the cell (0, 0). */
  origin: readonly [x: number, y: number];
};

/** Width of the design. Everything else scales with the screen. */
export const HERO_DESIGN_WIDTH = 390;
/** Status bar of the design: the drawing moves down with a taller one. */
const DESIGN_STATUS_BAR = 34;
const MAP_RATIO = 900 / 780;
const DEFAULT_CELL_RADIUS = 34;
const CELL_SCALE = 0.95;
const FADE_ID = 'map-hero-fade';

/* eslint-disable @typescript-eslint/no-require-imports */
const MAPS = {
  dark: require('../../assets/hero/map-hero-dark.png') as ImageRequireSource,
  light: require('../../assets/hero/map-hero-light.png') as ImageRequireSource,
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */

function cellPoints(
  [q, r]: HeroCell,
  cellRadius: number,
  [originX, originY]: readonly [number, number],
): string {
  const x = originX + 1.5 * cellRadius * q;
  const y = originY + Math.sqrt(3) * cellRadius * (r + q / 2);
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3;
    const px = x + cellRadius * CELL_SCALE * Math.cos(angle);
    const py = y + cellRadius * CELL_SCALE * Math.sin(angle);
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  }).join(' ');
}

/** Map with a few zones behind the top of a screen. Decorative: screen readers skip it. */
export function MapHero({
  drawing,
  topInset,
}: {
  drawing: HeroDrawing;
  topInset: number;
}): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const scale = width / HERO_DESIGN_WIDTH;
  const { cells, cellRadius = DEFAULT_CELL_RADIUS, mapOffset, origin } = drawing;
  const mapWidth = (drawing.mapWidth ?? HERO_DESIGN_WIDTH) * scale;
  const extraTop = Math.max(0, topInset - DESIGN_STATUS_BAR);
  const height = drawing.height * scale + extraTop;
  const colorOf = {
    done: colors.progress,
    joined: colors.success,
    next: colors.brand.primary,
  } as const;

  return (
    <View
      style={[styles.hero, { height }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={MAPS[scheme]}
        style={{ width: mapWidth, height: mapWidth * MAP_RATIO, marginTop: -mapOffset * scale }}
        fadeDuration={0}
      />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={FADE_ID} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.45" stopColor={colors.background.primary} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.background.primary} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        {cells.map((cell) => {
          const kind = cell[2];
          const isNext = kind === 'next';
          return (
            <Polygon
              key={`${cell[0]}:${cell[1]}`}
              points={cellPoints(cell, cellRadius * scale, [
                origin[0] * scale,
                origin[1] * scale + extraTop,
              ])}
              fill={isNext ? 'none' : colorOf[kind]}
              fillOpacity={opacity.fillHeaderZone}
              stroke={colorOf[kind]}
              strokeWidth={isNext ? 3 : 2}
              strokeLinejoin="round"
            />
          );
        })}
        <Rect width={width} height={height} fill={`url(#${FADE_ID})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
});
