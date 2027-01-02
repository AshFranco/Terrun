import React from 'react';
import Svg, { Circle, ClipPath, Defs, G, Line, Polygon } from 'react-native-svg';

import type { ZoneStatus } from '@/api';
import { useTheme } from '@/theme';

import {
  IN_PROGRESS_DASH_PX,
  LEGEND_FREE_LINE_WIDTH,
  OWNED_INNER_LINE_WIDTH,
  zoneFill,
  zoneLine,
} from './zoneMapStyle';

/** Drawing box: a flat-top hexagon like the ones H3 draws on the map. */
const BOX = { width: 36, height: 32 } as const;
const RADIUS = 13;
const INNER_RADIUS = 9;
const SHAPE_ID = 'zone-swatch-shape';

function hexagon(radius: number): string {
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3;
    const x = BOX.width / 2 + radius * Math.cos(angle);
    const y = BOX.height / 2 + radius * Math.sin(angle);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');
}

const DOTS = [-6, 0, 6].flatMap((x) => [-6, 0, 6].map((y) => ({ x, y })));
const STRIPES = [-18, -12, -6, 0, 6, 12, 18];

/**
 * Small hexagon that shows how a zone status looks on the map (legend of P-07, CTZ-54), with the
 * measures of `ZonesLayer`. «Libre» has a full outline, as in the approved drawing (`P-07-mapa-*`).
 */
export function ZoneSwatch({ status }: { status: ZoneStatus }): React.JSX.Element {
  const { colors } = useTheme();
  const fill = zoneFill(status, colors);
  const line = zoneLine(status, colors);
  const isFree = status === 'free';
  const cx = BOX.width / 2;
  const cy = BOX.height / 2;
  const shapeId = `${SHAPE_ID}-${status}`;

  return (
    <Svg width={BOX.width} height={BOX.height} testID={`zone-swatch-${status}`}>
      <Defs>
        <ClipPath id={shapeId}>
          <Polygon points={hexagon(RADIUS)} />
        </ClipPath>
      </Defs>
      <Polygon points={hexagon(RADIUS)} fill={fill.color} fillOpacity={fill.opacity} />

      {status === 'conquered'
        ? DOTS.map(({ x, y }) => (
            <Circle key={`${x}:${y}`} cx={cx + x} cy={cy + y} r={1.1} fill={line.color} />
          ))
        : null}

      {status === 'owned_by_other' ? (
        <G clipPath={`url(#${shapeId})`}>
          {STRIPES.map((x) => (
            <Line
              key={x}
              x1={cx + x - cy}
              y1={BOX.height}
              x2={cx + x + cy}
              y2={0}
              stroke={line.color}
              strokeWidth={1.6}
            />
          ))}
        </G>
      ) : null}

      <Polygon
        points={hexagon(RADIUS)}
        fill="none"
        stroke={isFree ? colors.text.secondary : line.color}
        strokeWidth={isFree ? LEGEND_FREE_LINE_WIDTH : line.width}
        strokeDasharray={status === 'in_progress' ? [...IN_PROGRESS_DASH_PX] : undefined}
        strokeLinejoin="round"
      />

      {status === 'owned_by_me' ? (
        <>
          <Polygon
            points={hexagon(INNER_RADIUS)}
            fill="none"
            stroke={line.color}
            strokeWidth={OWNED_INNER_LINE_WIDTH}
            strokeLinejoin="round"
          />
          <Circle cx={cx} cy={cy} r={5} fill="none" stroke={line.color} strokeWidth={1.4} />
          <Line x1={cx} y1={cy - 2.8} x2={cx} y2={cy} stroke={line.color} strokeWidth={1.4} />
          <Line x1={cx} y1={cy} x2={cx + 2} y2={cy + 1} stroke={line.color} strokeWidth={1.4} />
        </>
      ) : null}
    </Svg>
  );
}
