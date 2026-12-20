import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { icon, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { isPodiumRank } from './leaderboardSelection';

/** A pointy-top hexagon as tall as the rank column. */
const BADGE_HEIGHT = spacing.xxl;
const BADGE_WIDTH = (BADGE_HEIGHT * Math.sqrt(3)) / 2;

export function hexagonPoints(width: number, height: number, inset: number): string {
  const cx = width / 2;
  const cy = height / 2;
  const r = height / 2 - inset;
  return [30, 90, 150, 210, 270, 330]
    .map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return `${(cx + r * Math.cos(rad)).toFixed(2)},${(cy + r * Math.sin(rad)).toFixed(2)}`;
    })
    .join(' ');
}

export type RankBadgeProps = {
  rank: number;
  /** The runner's own row sits on `elevated`, where `border.strong` is under 3:1 in dark mode. */
  onElevated?: boolean;
  testID?: string;
};

/**
 * The rank never relies on color alone (P-23): 1st to 3rd carry a hexagon (filled for 1st,
 * outlined for 2nd and 3rd) and every rank shows its number. Ties share the rank (1, 1, 3).
 * The fill is neutral (`text.primary`): cyan is kept for the runner's own row (one cyan per
 * screen, brand manual p. 16).
 */
export function RankBadge({ rank, onElevated = false, testID }: RankBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const podium = isPodiumRank(rank);
  const filled = rank === 1;
  const outline = onElevated ? colors.text.primary : colors.border.strong;
  const points = hexagonPoints(BADGE_WIDTH, BADGE_HEIGHT, icon.stroke / 2);

  return (
    <View style={styles.column} testID={testID}>
      {podium ? (
        <Svg
          width={BADGE_WIDTH}
          height={BADGE_HEIGHT}
          style={StyleSheet.absoluteFill}
          testID={testID ? `${testID}-hexagon-${filled ? 'filled' : 'outline'}` : undefined}
        >
          <Polygon
            points={points}
            fill={filled ? colors.text.primary : 'none'}
            stroke={filled ? colors.text.primary : outline}
            strokeWidth={icon.stroke}
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
      <Text
        style={[
          styles.number,
          filled ? styles.numberOnFilled : podium ? styles.numberPodium : styles.numberPlain,
        ]}
      >
        {rank}
      </Text>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    column: {
      width: BADGE_WIDTH,
      height: BADGE_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    number: {
      ...typography.scale.body,
      ...typography.font.bold,
      ...typography.tabularNumbers,
    },
    numberOnFilled: { color: colors.background.primary },
    numberPodium: { color: colors.text.primary },
    numberPlain: { color: colors.text.secondary },
  });
}
