import React from 'react';
import Svg, { Polygon } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Center cell first, then the six around it, in axial coordinates. */
const CELLS = [
  [0, 0],
  [0, -1],
  [1, -1],
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
] as const;

const CELL_RADIUS = 12;
const BOX = 70;
/** Width of the lines in dp, the same at any size. */
const STROKE = 1.6;

function cellPoints(q: number, r: number): string {
  const x = 1.5 * CELL_RADIUS * q;
  const y = Math.sqrt(3) * CELL_RADIUS * (r + q / 2);
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3;
    const px = x + CELL_RADIUS * 0.9 * Math.cos(angle);
    const py = y + CELL_RADIUS * 0.9 * Math.sin(angle);
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  }).join(' ');
}

const SHAPES = CELLS.map(([q, r]) => cellPoints(q, r));

export type SevenCellsProps = {
  filled: number;
  size: number;
  /** Color of the filled cells. Defaults to the one of the runner's own zones on the map. */
  color?: string;
};

/** Decorative drawing of a zone with its seven cells; the text next to it gives the number. */
export function SevenCells({ filled, size, color }: SevenCellsProps): React.JSX.Element {
  const { colors } = useTheme();
  const fill = color ?? colors.territory.own;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${-BOX / 2} ${-BOX / 2} ${BOX} ${BOX}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {SHAPES.map((points, index) => (
        <Polygon
          key={points}
          points={points}
          fill={index < filled ? fill : 'none'}
          stroke={index < filled ? fill : colors.border.strong}
          strokeWidth={(STROKE * BOX) / size}
        />
      ))}
    </Svg>
  );
}
