import React from 'react';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Polygon } from 'react-native-svg';

import type { ZoneStatus } from '@/api';
import { SUB_CELLS_PER_ZONE } from '@/map/zone/zoneGeometry';
import { opacity, useTheme, type ColorPalette } from '@/theme';

/** `at_risk` is a zone of mine that the API marks as at risk. */
export type ZoneSwatchState = ZoneStatus | 'at_risk';

const SIZE = { width: 52, height: 46 } as const;
const VIEW_BOX = '-56 -50 112 100';
const RADIUS = 50;
const SHAPE_ID = 'zone-swatch-shape';
/** The sample ring of «En progreso»: cells done and the mark of the goal. */
const SAMPLE = { done: 2, goal: 5 } as const;
const RING_RADIUS = 17;

function hexagon(radius: number): string {
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3;
    return `${(radius * Math.cos(angle)).toFixed(1)},${(radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

/** Point of the ring after some cells, clockwise from the top. */
function onRing(cells: number, radius: number): { x: number; y: number } {
  const angle = (cells / SUB_CELLS_PER_ZONE) * 2 * Math.PI;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

type SwatchStyle = {
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  dash?: string;
};

/** Same tokens as `ZonesLayer`. «Libre» has a full outline here, so it reads at this size. */
function swatchStyle(state: ZoneSwatchState, { territory, background }: ColorPalette): SwatchStyle {
  switch (state) {
    case 'free':
      return { fill: territory.free, fillOpacity: 0, stroke: territory.free, strokeWidth: 4 };
    case 'in_progress':
      return {
        fill: background.elevated,
        fillOpacity: opacity.fillZoneProgress,
        stroke: territory.progress,
        strokeWidth: 4,
        dash: '9 7',
      };
    case 'conquered':
      return {
        fill: territory.own,
        fillOpacity: opacity.fillTerritory,
        stroke: territory.own,
        strokeWidth: 4,
      };
    case 'owned_by_me':
      return {
        fill: territory.own,
        fillOpacity: opacity.fillZoneOwned,
        stroke: territory.own,
        strokeWidth: 6,
      };
    case 'at_risk':
      return {
        fill: territory.own,
        fillOpacity: opacity.fillZoneAtRisk,
        stroke: territory.own,
        strokeWidth: 4,
        dash: '14 8',
      };
    case 'owned_by_other':
      return {
        fill: territory.other,
        fillOpacity: opacity.fillZoneOther,
        stroke: territory.other,
        strokeWidth: 4,
      };
  }
}

const DOTS = [-30, -15, 0, 15, 30].flatMap((x) => [-30, -15, 0, 15, 30].map((y) => ({ x, y })));
const STRIPES = [-48, -32, -16, 0, 16, 32, 48];

/** Small hexagon that shows how a zone state looks on the map (legend of P-07). */
export function ZoneSwatch({ state }: { state: ZoneSwatchState }): React.JSX.Element {
  const { colors } = useTheme();
  const style = swatchStyle(state, colors);
  const shapeId = `${SHAPE_ID}-${state}`;
  const done = onRing(SAMPLE.done, RING_RADIUS);
  const goal = [onRing(SAMPLE.goal, 12), onRing(SAMPLE.goal, 23)] as const;

  return (
    <Svg width={SIZE.width} height={SIZE.height} viewBox={VIEW_BOX} testID={`zone-swatch-${state}`}>
      <Defs>
        <ClipPath id={shapeId}>
          <Polygon points={hexagon(RADIUS - 1)} />
        </ClipPath>
      </Defs>
      <Polygon points={hexagon(RADIUS)} fill={style.fill} fillOpacity={style.fillOpacity} />

      {state === 'conquered'
        ? DOTS.map(({ x, y }) => (
            <Circle key={`${x}:${y}`} cx={x} cy={y} r={2.6} fill={style.stroke} />
          ))
        : null}

      {state === 'owned_by_other' ? (
        <G clipPath={`url(#${shapeId})`}>
          {STRIPES.map((x) => (
            <Line
              key={x}
              x1={x - 44}
              y1={44}
              x2={x + 44}
              y2={-44}
              stroke={style.stroke}
              strokeWidth={2.5}
            />
          ))}
        </G>
      ) : null}

      <Polygon
        points={hexagon(RADIUS)}
        fill="none"
        stroke={style.stroke}
        strokeWidth={style.strokeWidth}
        strokeDasharray={style.dash}
        strokeLinejoin="round"
      />

      {state === 'in_progress' ? (
        <>
          <Circle r={RING_RADIUS} fill="none" stroke={colors.border.strong} strokeWidth={6} />
          <Path
            d={`M0 ${-RING_RADIUS}A${RING_RADIUS} ${RING_RADIUS} 0 0 1 ${done.x} ${done.y}`}
            fill="none"
            stroke={colors.territory.own}
            strokeWidth={6}
          />
          <Line
            x1={goal[0].x}
            y1={goal[0].y}
            x2={goal[1].x}
            y2={goal[1].y}
            stroke={colors.text.primary}
            strokeWidth={4}
          />
        </>
      ) : null}

      {state === 'owned_by_me' ? (
        <>
          <Polygon points={hexagon(39)} fill="none" stroke={style.stroke} strokeWidth={3} />
          <Circle r={16} fill="none" stroke={style.stroke} strokeWidth={4} />
          <Path
            d="M0 -8V0L5 4"
            fill="none"
            stroke={style.stroke}
            strokeWidth={4}
            strokeLinecap="round"
          />
        </>
      ) : null}

      {state === 'at_risk' ? (
        <>
          <Path
            d="M0 -18L20 16H-20Z"
            fill="none"
            stroke={style.stroke}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <Line
            x1={0}
            y1={-5}
            x2={0}
            y2={4}
            stroke={style.stroke}
            strokeWidth={4}
            strokeLinecap="round"
          />
          <Circle cy={10.5} r={2.4} fill={style.stroke} />
        </>
      ) : null}
    </Svg>
  );
}
