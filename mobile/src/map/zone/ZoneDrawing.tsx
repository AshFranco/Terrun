import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Line, Pattern, Polygon } from 'react-native-svg';

import { opacity, useTheme } from '@/theme';

import { zoneOutlineStyle, type ZoneStatus } from './zoneDrawingStyle';
import { projectZone, toSvgPoints, type SubCell, type ZoneGeometry } from './zoneGeometry';

export type ZoneDrawingProps = {
  zone: { geometry: ZoneGeometry; subCells: SubCell[]; center: number[]; status: ZoneStatus };
  /** Side of the square drawing, in dp. */
  size: number;
  /** Already-translated description for screen readers, e.g. "3 de 7 sub-celdas visitadas…". */
  accessibilityLabel: string;
  testID?: string;
};

const DOT_RADIUS = 2.5;
const VISITED_MARK_RADIUS = 4;
const DOTS_PER_SIDE = 2;
const STRIPES_ID = 'zone-stripes';

/**
 * The zone and its 7 sub-cells drawn from the API geometry (P-13, CTZ-44).
 * The drawing is a single image for screen readers and is not interactive.
 */
export function ZoneDrawing({
  zone,
  size,
  accessibilityLabel,
  testID,
}: ZoneDrawingProps): React.JSX.Element {
  const { colors } = useTheme();
  const projected = useMemo(() => projectZone(zone, size, size * 0.06), [zone, size]);
  const outline = zoneOutlineStyle(zone.status, colors);
  const outlinePoints = toSvgPoints(projected.outline);

  // Dots evenly placed along each side of the outline (the "mine" pattern from D-52).
  const dots = outline.dots
    ? projected.outline.flatMap((from, i) => {
        const to = projected.outline[(i + 1) % projected.outline.length] ?? from;
        return Array.from({ length: DOTS_PER_SIDE }, (_, k) => {
          const t = (k + 1) / (DOTS_PER_SIDE + 1);
          return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
        });
      })
    : [];

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        {outline.stripes ? (
          <Defs>
            <Pattern
              id={STRIPES_ID}
              width={8}
              height={8}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Line
                x1={0}
                y1={0}
                x2={0}
                y2={8}
                stroke={colors.territory.other}
                strokeWidth={2}
                strokeOpacity={opacity.fillTerritory * 2}
              />
            </Pattern>
          </Defs>
        ) : null}

        {projected.subCells.map((cell) => (
          <Polygon
            key={cell.position}
            testID={`sub-cell-${cell.position}`}
            points={toSvgPoints(cell.points)}
            fill={cell.isVisited ? colors.territory.own : colors.background.surface}
            fillOpacity={cell.isVisited ? opacity.fillTerritory : 1}
            stroke={cell.isVisited ? colors.territory.own : colors.border.strong}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        ))}

        {/* A mark on every visited sub-cell, so "visited" never depends on color alone. */}
        {projected.subCells
          .filter((cell) => cell.isVisited)
          .map((cell) => (
            <Circle
              key={`mark-${cell.position}`}
              testID={`sub-cell-mark-${cell.position}`}
              cx={cell.centre.x}
              cy={cell.centre.y}
              r={VISITED_MARK_RADIUS}
              fill={colors.territory.own}
            />
          ))}

        {/* The outline goes on top: H3 sub-cells overflow the zone corners and would hide the
            dashed line or the stripes that tell the states apart. */}
        <Polygon
          testID="zone-outline"
          points={outlinePoints}
          fill={outline.stripes ? `url(#${STRIPES_ID})` : 'none'}
          stroke={outline.stroke}
          strokeWidth={outline.strokeWidth}
          strokeDasharray={outline.dashed ? '6 5' : undefined}
          strokeLinejoin="round"
        />

        {dots.map((dot, i) => (
          <Circle
            key={`dot-${i}`}
            testID="zone-owner-dot"
            cx={dot.x}
            cy={dot.y}
            r={DOT_RADIUS}
            fill={colors.territory.own}
          />
        ))}
      </Svg>
    </View>
  );
}
