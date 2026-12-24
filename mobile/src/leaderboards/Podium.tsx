import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { LeaderboardEntry, LeaderboardMetric } from '@/api';
import { t } from '@/i18n';
import { icon, leaderboard, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { orderPodium, podiumSize, type PodiumSize } from './leaderboardSelection';
import { formatLeaderboardValue } from './leaderboardText';

const { podiumHexRadius, podiumRingOffset } = leaderboard;

/** Room for the largest hexagon with its ring, so every column lines its hexagon up at the bottom. */
const HEX_AREA_HEIGHT = 2 * (podiumHexRadius.first + podiumRingOffset + icon.stroke);

/** Points of a pointy-top hexagon centered in a `width` x `height` box, `inset` from its edge. */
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

function hexBox(radius: number): { width: number; height: number } {
  return { width: Math.sqrt(3) * radius, height: 2 * radius };
}

type PodiumProps = {
  items: readonly LeaderboardEntry[];
  metric: LeaderboardMetric;
  myUserId: string | null;
};

/**
 * P-23 v2 podium: the top 3 as hexagons whose size goes by rank (1st filled and largest, 2nd and
 * 3rd outlined), in the classic 2-1-3 order unless there is a tie. The runner's own place gets a
 * ring in `text.primary`: neutral, because the only cyan is the «Tu puesto» card.
 */
export function Podium({ items, metric, myUserId }: PodiumProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View
      style={styles.podium}
      role="list"
      aria-label={t('ranking.accessibility.podium')}
      testID="ranking-podium"
    >
      {orderPodium(items).map((entry) => (
        <PodiumPlace
          key={entry.runner.id}
          entry={entry}
          metric={metric}
          isMe={entry.runner.id === myUserId}
          styles={styles}
          colors={colors}
        />
      ))}
    </View>
  );
}

type Styles = ReturnType<typeof createStyles>;

function PodiumPlace({
  entry,
  metric,
  isMe,
  styles,
  colors,
}: {
  entry: LeaderboardEntry;
  metric: LeaderboardMetric;
  isMe: boolean;
  styles: Styles;
  colors: ColorPalette;
}): React.JSX.Element {
  const size = podiumSize(entry.rank);
  const filled = size === 'first';
  const radius = podiumHexRadius[size];
  const outerRadius = isMe ? radius + podiumRingOffset + icon.stroke / 2 : radius;
  const box = hexBox(outerRadius);
  const handle = entry.runner.handle;
  const value = formatLeaderboardValue(metric, entry.value);
  const label = isMe
    ? t('ranking.accessibility.rowMe', { rank: entry.rank, value })
    : t('ranking.accessibility.row', { rank: entry.rank, handle, value });

  return (
    <View
      style={styles.place}
      role="listitem"
      accessible
      accessibilityLabel={label}
      testID={`ranking-podium-${handle}`}
    >
      <View style={styles.hexArea}>
        <View style={box}>
          <Svg
            width={box.width}
            height={box.height}
            style={StyleSheet.absoluteFill}
            testID={`ranking-podium-${handle}-${size}-${filled ? 'filled' : 'outline'}`}
          >
            {isMe ? (
              <Polygon
                points={hexagonPoints(box.width, box.height, icon.stroke / 2)}
                fill="none"
                stroke={colors.text.primary}
                strokeWidth={icon.stroke}
                strokeLinejoin="round"
                testID={`ranking-podium-${handle}-ring`}
              />
            ) : null}
            <Polygon
              points={hexagonPoints(box.width, box.height, outerRadius - radius + icon.stroke / 2)}
              fill={filled ? colors.text.primary : colors.background.elevated}
              stroke={filled ? colors.text.primary : colors.border.strong}
              strokeWidth={icon.stroke}
              strokeLinejoin="round"
            />
          </Svg>
          <View style={styles.numberBox}>
            <Text style={filled ? styles.numberFirst : styles.number}>{entry.rank}</Text>
          </View>
        </View>
      </View>
      <Text style={[styles.handle, isMe ? styles.handleMe : undefined]} numberOfLines={1}>
        {t('ranking.handle', { handle })}
      </Text>
      <Text style={styles.value} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Loading podium: the three hexagons in their 2-1-3 places and sizes, without text. */
export function PodiumSkeleton(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const sizes: PodiumSize[] = ['second', 'first', 'third'];

  return (
    <View style={styles.podium} testID="ranking-podium-skeleton">
      {sizes.map((size) => {
        const box = hexBox(podiumHexRadius[size]);
        return (
          <View key={size} style={styles.place}>
            <View style={styles.hexArea}>
              <Svg width={box.width} height={box.height}>
                <Polygon
                  points={hexagonPoints(box.width, box.height, 0)}
                  fill={colors.background.elevated}
                />
              </Svg>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    podium: {
      flexDirection: 'row',
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
    },
    place: {
      flex: 1,
      alignItems: 'center',
      gap: spacing.xs,
    },
    hexArea: {
      height: HEX_AREA_HEIGHT,
      justifyContent: 'flex-end',
      alignItems: 'center',
      marginBottom: spacing.xs,
    },
    numberBox: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numberFirst: {
      ...leaderboard.podiumNumberFirst,
      ...typography.tabularNumbers,
      color: colors.background.primary,
    },
    number: {
      ...leaderboard.podiumNumber,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    handle: {
      ...typography.scale.label,
      color: colors.text.primary,
      maxWidth: '100%',
    },
    handleMe: {
      ...typography.font.bold,
    },
    value: {
      ...typography.scale.label,
      ...typography.font.regular,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
