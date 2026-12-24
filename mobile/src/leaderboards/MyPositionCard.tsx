import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type DimensionValue } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { LeaderboardMetric, LeaderboardPosition } from '@/api';
import { t } from '@/i18n';
import { leaderboard, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { formatLeaderboardValue, formatMetricLabel } from './leaderboardText';

const { cellRadius, hexScale, columns, opacity } = leaderboard.texture;
const COLUMN_STEP = 1.5 * cellRadius;
const ROW_STEP = Math.sqrt(3) * cellRadius;
/** Enough rows for the card at the largest text size; the card clips the rest. */
const TEXTURE_ROWS = 8;
const TEXTURE_WIDTH = (columns - 1) * COLUMN_STEP + 2 * cellRadius;
const TEXTURE_HEIGHT = TEXTURE_ROWS * ROW_STEP;

type MyPositionCardProps = {
  me: LeaderboardPosition | null;
  metric: LeaderboardMetric;
  /** «14–20 dic» or «Desde el inicio». */
  periodText: string;
  /** The help line for the metric; `null` until its game parameters arrive. */
  help: string | null;
};

/**
 * P-23 v2 «Tu puesto» card, above the podium (it replaces the fixed bar of v1). The rank is the
 * hero number. Its border is cyan only when the runner has a place: that is the one cyan of the
 * screen. With `me = null` the border stays neutral and the card invites to run.
 */
export function MyPositionCard({
  me,
  metric,
  periodText,
  help,
}: MyPositionCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const metricName = formatMetricLabel(metric);
  const value = me ? formatLeaderboardValue(metric, me.value) : '';
  const label = me
    ? t('ranking.accessibility.meCard', {
        metric: metricName,
        period: periodText,
        rank: me.rank,
        value,
      })
    : t('ranking.accessibility.meCardNone', {
        metric: metricName,
        period: periodText,
        none: t('ranking.me.none'),
      });

  return (
    <View
      style={[styles.card, me ? styles.cardRanked : styles.cardNeutral]}
      accessible
      accessibilityLabel={help ? `${label} ${help}` : label}
      testID="ranking-me-card"
    >
      <HexTexture color={colors.border.strong} />
      <View style={styles.topRow}>
        <Text style={[styles.caption, styles.heading]} numberOfLines={1}>
          {t('ranking.me.heading', { metric: metricName })}
        </Text>
        <Text style={styles.caption} testID="ranking-period-range">
          {periodText}
        </Text>
      </View>
      {me ? (
        <View style={styles.rankRow}>
          <Text style={styles.rank} testID="ranking-me-rank">
            {t('ranking.me.rank', { rank: me.rank })}
          </Text>
          <Text style={styles.value} testID="ranking-me-value">
            {value}
          </Text>
        </View>
      ) : (
        <Text style={styles.none} testID="ranking-me-none">
          {t('ranking.me.none')}
        </Text>
      )}
      <Text style={styles.caption} testID="ranking-me-help">
        {help ?? ''}
      </Text>
    </View>
  );
}

const SKELETON_BARS: { width: DimensionValue; height: number }[] = [
  { width: '40%', height: spacing.md },
  { width: '30%', height: spacing.xxl },
];

/** Loading card: same frame and texture with neutral border, bars instead of text. */
export function MyPositionCardSkeleton(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.card, styles.cardNeutral]} testID="ranking-me-skeleton">
      <HexTexture color={colors.border.strong} />
      {SKELETON_BARS.map((bar, index) => (
        <View key={index} style={[styles.skeletonBar, bar]} />
      ))}
    </View>
  );
}

/**
 * The faint flat-top hexagon lattice on the right of the card, fading out to the left so the
 * texts on that side sit on the plain card. Decorative only.
 */
function HexTexture({ color }: { color: string }): React.JSX.Element {
  const hexes = useMemo(() => {
    const r = cellRadius * hexScale;
    const list: { key: string; points: string; strokeOpacity: number }[] = [];
    for (let column = 0; column < columns - 1; column += 1) {
      const strokeOpacity = opacity * (1 - column / (columns - 1));
      const cx = TEXTURE_WIDTH - cellRadius - column * COLUMN_STEP;
      const offset = column % 2 === 0 ? 0 : ROW_STEP / 2;
      for (let row = 0; row < TEXTURE_ROWS; row += 1) {
        const cy = row * ROW_STEP + offset - ROW_STEP / 2;
        const points = [0, 60, 120, 180, 240, 300]
          .map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return `${(cx + r * Math.cos(rad)).toFixed(2)},${(cy + r * Math.sin(rad)).toFixed(2)}`;
          })
          .join(' ');
        list.push({ key: `${column}-${row}`, points, strokeOpacity });
      }
    }
    return list;
  }, []);

  return (
    <View pointerEvents="none" style={textureStyles.box} testID="ranking-me-texture">
      <Svg width={TEXTURE_WIDTH} height={TEXTURE_HEIGHT}>
        {hexes.map((hex) => (
          <Polygon
            key={hex.key}
            points={hex.points}
            fill="none"
            stroke={color}
            strokeOpacity={hex.strokeOpacity}
            strokeWidth={1}
          />
        ))}
      </Svg>
    </View>
  );
}

const textureStyles = StyleSheet.create({
  box: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
});

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      gap: spacing.xs,
      padding: spacing.lg,
      borderRadius: radius.card,
      backgroundColor: colors.background.surface,
      overflow: 'hidden',
    },
    cardRanked: {
      borderWidth: leaderboard.meCardBorderWidth,
      borderColor: colors.brand.primary,
    },
    cardNeutral: {
      borderWidth: leaderboard.selectionBorderWidth,
      borderColor: colors.border.subtle,
    },
    topRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    heading: {
      flex: 1,
    },
    caption: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    rankRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    rank: {
      ...typography.scale.heroNumber,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    value: {
      ...typography.scale.titleLg,
      ...typography.tabularNumbers,
      color: colors.text.primary,
      flexShrink: 1,
      textAlign: 'right',
    },
    none: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    skeletonBar: {
      borderRadius: radius.sm,
      backgroundColor: colors.background.elevated,
    },
  });
}
