import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Line, Pattern, Polygon } from 'react-native-svg';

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
/** The inner outline of the double border sits at this fraction of the zone size. */
const INNER_BORDER_SCALE = 0.86;
/** Clock badge radius as a fraction of the drawing size. */
const CLOCK_RADIUS_RATIO = 0.055;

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

  // Inner outline of the double border: the outline shrunk towards its centre (D-62).
  const innerOutlinePoints = useMemo(() => {
    const count = projected.outline.length || 1;
    const cx = projected.outline.reduce((sum, p) => sum + p.x, 0) / count;
    const cy = projected.outline.reduce((sum, p) => sum + p.y, 0) / count;
    return toSvgPoints(
      projected.outline.map((p) => ({
        x: cx + (p.x - cx) * INNER_BORDER_SCALE,
        y: cy + (p.y - cy) * INNER_BORDER_SCALE,
      })),
    );
  }, [projected.outline]);

  const clockRadius = size * CLOCK_RADIUS_RATIO;
  const clockCentre = { x: size - clockRadius - 2, y: clockRadius + 2 };

  // Dots evenly placed along each side of the outline: the "conquered" pattern (D-62).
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

        {outline.doubleBorder ? (
          <Polygon
            testID="zone-inner-outline"
            points={innerOutlinePoints}
            fill="none"
            stroke={outline.stroke}
            strokeWidth={outline.strokeWidth * 0.6}
            strokeLinejoin="round"
          />
        ) : null}

        {dots.map((dot, i) => (
          <Circle
            key={`dot-${i}`}
            testID="zone-conquest-dot"
            cx={dot.x}
            cy={dot.y}
            r={DOT_RADIUS}
            fill={colors.territory.own}
          />
        ))}

        {/* Clock badge (stroke 2, like the Tabler icons): the zone is owned while it keeps the
            lead in the last 30 days. */}
        {outline.clock ? (
          <G testID="zone-owner-clock">
            <Circle
              cx={clockCentre.x}
              cy={clockCentre.y}
              r={clockRadius}
              fill={colors.background.surface}
              stroke={colors.territory.own}
              strokeWidth={2}
            />
            <Line
              x1={clockCentre.x}
              y1={clockCentre.y}
              x2={clockCentre.x}
              y2={clockCentre.y - clockRadius * 0.55}
              stroke={colors.territory.own}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <Line
              x1={clockCentre.x}
              y1={clockCentre.y}
              x2={clockCentre.x + clockRadius * 0.45}
              y2={clockCentre.y}
              stroke={colors.territory.own}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}
