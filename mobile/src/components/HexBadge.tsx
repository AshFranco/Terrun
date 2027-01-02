import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { useTheme } from '@/theme';

const BOX = { width: 112, height: 100 } as const;

/** Flat-top hexagon like the ones of the map, in the box of the badge. */
function hexagonPoints(radius: number): string {
  return Array.from({ length: 6 }, (_, side) => {
    const angle = (side * Math.PI) / 3;
    return `${(radius * Math.cos(angle)).toFixed(1)},${(radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

const HEXAGON = hexagonPoints(50);

/** Height of a badge of this width, to reserve its space. */
export function hexBadgeHeight(size: number): number {
  return Math.round(size * (BOX.height / BOX.width));
}

export type HexBadgeProps = {
  size: number;
  /** Border color. Defaults to `border.strong`. */
  color?: string;
  fill?: string;
  fillOpacity?: number;
  /** Width of the border in dp. */
  strokeWidth?: number;
  dashed?: boolean;
  children?: React.ReactNode;
  testID?: string;
};

/** Hexagon with an icon, a letter or a photo inside: avatars, badges and status marks. */
export function HexBadge({
  size,
  color,
  fill,
  fillOpacity = 1,
  strokeWidth = 2,
  dashed = false,
  children,
  testID,
}: HexBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const height = hexBadgeHeight(size);
  const stroke = (strokeWidth * BOX.width) / size;

  return (
    <View style={[styles.box, { width: size, height }]} testID={testID}>
      <Svg
        width={size}
        height={height}
        viewBox={`${-BOX.width / 2} ${-BOX.height / 2} ${BOX.width} ${BOX.height}`}
        style={StyleSheet.absoluteFill}
      >
        <Polygon
          points={HEXAGON}
          fill={fill ?? colors.background.elevated}
          fillOpacity={fillOpacity}
          stroke={color ?? colors.border.strong}
          strokeWidth={stroke}
          strokeLinejoin="round"
          strokeDasharray={dashed ? `${stroke * 3} ${stroke * 3}` : undefined}
        />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
