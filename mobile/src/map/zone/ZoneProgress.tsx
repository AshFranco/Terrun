import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { useTheme } from '@/theme';

import { toSvgPoints, type SubCell } from './zoneGeometry';
import { layoutProgressSlots, pointyHexagon, slotCentre } from './zoneProgressLayout';

export type ZoneProgressProps = {
  /** The 7 sub-cells of `GET /zones/{h3}`: only `position`, `isVisited` and the centre are used. */
  subCells: SubCell[];
  /** Zone centre `[lon, lat]`, to place each sub-cell in its slot. */
  center: number[];
  /**
   * Distance from a cell centre to its corners, in dp. The design uses 11.5 for the small version
   * on the card and 28 or more for the large one at the top of the screen.
   */
  cellRadius: number;
  /** Already-translated description, e.g. "3 de 7 celdas visitadas. Estado: En progreso." */
  accessibilityLabel: string;
  /** The zone screen uses `zone-progress-cells`; `zone-progress` is its progress text. */
  testID?: string;
};

/** Each cell is drawn slightly smaller than its slot, so the cells read as separate shapes. */
const CELL_FILL_RATIO = 0.93;
const VISITED_STROKE = 1.2;
const EMPTY_STROKE = 1.4;

/**
 * Zone progress component (P-13, CTZ-44; manual p. 24): 7 regular cells in rows of 2/3/2.
 * A visited cell is filled with `territory.own`; an empty one keeps the background fill and a
 * `border.strong` outline (3:1 or more), so filled versus hollow does not depend on hue alone.
 * It shows which cells are visited, by position, never the order in which they were run.
 * It is a single image for screen readers and is not interactive.
 */
export function ZoneProgress({
  subCells,
  center,
  cellRadius,
  accessibilityLabel,
  testID,
}: ZoneProgressProps): React.JSX.Element {
  const { colors } = useTheme();
  const slots = useMemo(() => layoutProgressSlots(subCells, center), [subCells, center]);

  const drawn = cellRadius * CELL_FILL_RATIO;
  const margin = EMPTY_STROKE;
  const width = 2 * Math.sqrt(3) * cellRadius + Math.sqrt(3) * drawn + 2 * margin;
  const height = 3 * cellRadius + 2 * drawn + 2 * margin;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ width, height }}
    >
      <Svg width={width} height={height}>
        {slots.map(({ slot, position, isVisited }) => {
          const centre = slotCentre(slot, cellRadius);
          const points = pointyHexagon(centre.x + width / 2, centre.y + height / 2, drawn);
          return (
            <Polygon
              key={position}
              testID={`progress-cell-${position}`}
              points={toSvgPoints(points)}
              fill={isVisited ? colors.territory.own : colors.background.primary}
              stroke={isVisited ? colors.territory.own : colors.border.strong}
              strokeWidth={isVisited ? VISITED_STROKE : EMPTY_STROKE}
              strokeLinejoin="round"
            />
          );
        })}
      </Svg>
    </View>
  );
}
