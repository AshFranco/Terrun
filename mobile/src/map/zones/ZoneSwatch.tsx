import React from 'react';
import Svg, { Circle, ClipPath, Defs, G, Line, Polygon } from 'react-native-svg';

import type { ZoneStatus } from '@/api';
import { opacity, useTheme, type ColorPalette } from '@/theme';

/** Drawing box: a flat-top hexagon like the ones H3 draws on the map. */
const BOX = { width: 36, height: 32 } as const;
const RADIUS = 16;
const INNER_RADIUS = 11.5;
const SHAPE_ID = 'zone-swatch-shape';

function hexagon(radius: number): string {
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3;
    const x = BOX.width / 2 + radius * Math.cos(angle);
    const y = BOX.height / 2 + radius * Math.sin(angle);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');
}

type SwatchStyle = { fill: string; fillOpacity: number; stroke: string; strokeWidth: number };

/** Same tokens as `ZonesLayer`. «Libre» has a full outline here, so it reads at this size. */
function swatchStyle(status: ZoneStatus, colors: ColorPalette): SwatchStyle {
  const { territory, background } = colors;
  switch (status) {
    case 'free':
      return { fill: territory.free, fillOpacity: 0, stroke: territory.free, strokeWidth: 1.5 };
    case 'in_progress':
      return {
        fill: background.elevated,
        fillOpacity: opacity.fillZoneProgress,
        stroke: territory.progress,
        strokeWidth: 2,
      };
    case 'conquered':
      return {
        fill: territory.own,
        fillOpacity: opacity.fillTerritory,
        stroke: territory.own,
        strokeWidth: 2,
      };
    case 'owned_by_me':
      return {
        fill: territory.own,
        fillOpacity: opacity.fillZoneOwned,
        stroke: territory.own,
        strokeWidth: 2.4,
      };
    case 'owned_by_other':
      return {
        fill: territory.other,
        fillOpacity: opacity.fillZoneOther,
        stroke: territory.other,
        strokeWidth: 2,
      };
  }
}

const DOTS = [-6, 0, 6].flatMap((x) => [-6, 0, 6].map((y) => ({ x, y })));
const STRIPES = [-18, -12, -6, 0, 6, 12, 18];

/** Small hexagon that shows how a zone status looks on the map (legend of P-07, CTZ-54). */
export function ZoneSwatch({ status }: { status: ZoneStatus }): React.JSX.Element {
  const { colors } = useTheme();
  const style = swatchStyle(status, colors);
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
      <Polygon points={hexagon(RADIUS)} fill={style.fill} fillOpacity={style.fillOpacity} />

      {status === 'conquered'
        ? DOTS.map(({ x, y }) => (
            <Circle key={`${x}:${y}`} cx={cx + x} cy={cy + y} r={1.1} fill={style.stroke} />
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
              stroke={style.stroke}
              strokeWidth={1.6}
            />
          ))}
        </G>
      ) : null}

      <Polygon
        points={hexagon(RADIUS - style.strokeWidth / 2)}
        fill="none"
        stroke={style.stroke}
        strokeWidth={style.strokeWidth}
        strokeDasharray={status === 'in_progress' ? '5 3.5' : undefined}
        strokeLinejoin="round"
      />

      {status === 'owned_by_me' ? (
        <>
          <Polygon
            points={hexagon(INNER_RADIUS)}
            fill="none"
            stroke={style.stroke}
            strokeWidth={1.2}
            strokeLinejoin="round"
          />
          <Circle cx={cx} cy={cy} r={5} fill="none" stroke={style.stroke} strokeWidth={1.4} />
          <Line x1={cx} y1={cy - 2.8} x2={cx} y2={cy} stroke={style.stroke} strokeWidth={1.4} />
          <Line x1={cx} y1={cy} x2={cx + 2} y2={cy + 1} stroke={style.stroke} strokeWidth={1.4} />
        </>
      ) : null}
    </Svg>
  );
}
