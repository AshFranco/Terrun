import React from 'react';
import Svg, { Circle, Defs, Path, Pattern, Polygon, Rect } from 'react-native-svg';

import type { ZoneStatus } from '@/api';
import { useTheme } from '@/theme';

import {
  IN_PROGRESS_DASH_PX,
  LEGEND_FREE_LINE_WIDTH,
  OWNED_INNER_LINE_WIDTH,
  zoneFill,
  zoneLine,
} from './zoneMapStyle';

const SIZE = 32;
const CENTRE = SIZE / 2;
const OUTER_RADIUS = 14;
const INNER_RADIUS = 9.5;
const CLOCK_RADIUS = 4.5;

/** Flat-top hexagon around the centre of the sample. */
function hexagon(radius: number): string {
  return Array.from({ length: 6 }, (_, k) => {
    const angle = (Math.PI / 3) * k;
    return `${CENTRE + radius * Math.cos(angle)},${CENTRE + radius * Math.sin(angle)}`;
  }).join(' ');
}

/** The dot and stripe tiles are the ones of the map images (`assets/map`, D-62). */
function patternTile(status: ZoneStatus, color: string): React.JSX.Element | null {
  if (status === 'conquered') {
    return (
      <Pattern id="legend-dots" width={9} height={9} patternUnits="userSpaceOnUse">
        <Circle cx={4.5} cy={4.5} r={1.5} fill={color} />
      </Pattern>
    );
  }
  if (status === 'owned_by_other') {
    return (
      <Pattern
        id="legend-stripes"
        width={8}
        height={8}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <Rect width={2.4} height={8} fill={color} />
      </Pattern>
    );
  }
  return null;
}

/**
 * One state of the map, drawn with the colors, fills and widths of `ZonesLayer`. The outlines are
 * fully opaque, as in the approved drawing.
 */
export function ZoneLegendSample({ status }: { status: ZoneStatus }): React.JSX.Element {
  const { colors } = useTheme();
  const fill = zoneFill(status, colors);
  const line = zoneLine(status, colors);
  const isFree = status === 'free';
  const tile = patternTile(status, line.color);
  const patternId = status === 'conquered' ? 'legend-dots' : 'legend-stripes';

  return (
    <Svg width={SIZE} height={SIZE} testID={`map-legend-sample-${status}`}>
      {tile ? <Defs>{tile}</Defs> : null}
      <Polygon points={hexagon(OUTER_RADIUS)} fill={fill.color} fillOpacity={fill.opacity} />
      {tile ? <Polygon points={hexagon(OUTER_RADIUS)} fill={`url(#${patternId})`} /> : null}
      <Polygon
        points={hexagon(OUTER_RADIUS)}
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
          <Circle
            cx={CENTRE}
            cy={CENTRE}
            r={CLOCK_RADIUS}
            fill="none"
            stroke={line.color}
            strokeWidth={OWNED_INNER_LINE_WIDTH}
          />
          <Path
            d={`M${CENTRE} ${CENTRE - 2.4}V${CENTRE}l1.6 1.2`}
            fill="none"
            stroke={line.color}
            strokeWidth={OWNED_INNER_LINE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
    </Svg>
  );
}
