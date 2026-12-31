import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import {
  useAllNeighborhoodsQuery,
  useLeaderboardQuery,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardPosition,
} from '@/api';
import { Button } from '@/components';
import { t } from '@/i18n';
import { useSessionStore } from '@/state';
import { icon, layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { MetricChips, NeighborhoodPicker, SegmentedControl } from './LeaderboardSelectors';
import {
  INITIAL_LEADERBOARD_SELECTION,
  LEADERBOARD_PERIODS,
  LEADERBOARD_SCOPES,
  selectMetric,
  selectNeighborhood,
  selectPeriod,
  selectScope,
  shouldShowMyPositionBar,
  toLeaderboardRequest,
  type LeaderboardSelection,
} from './leaderboardSelection';
import {
  formatLeaderboardValue,
  formatPeriodLabel,
  formatPeriodRange,
  formatScopeLabel,
} from './leaderboardText';
import { hexagonPoints, RankBadge } from './RankBadge';

const SKELETON_ROWS = 6;
const EMPTY_HEXAGON_HEIGHT = 2 * spacing.xxl;
const EMPTY_HEXAGON_WIDTH = (EMPTY_HEXAGON_HEIGHT * Math.sqrt(3)) / 2;

type ListState = 'loading' | 'error' | 'empty' | 'ready';

/**
 * P-23 Rankings (CTZ-45, RF-27, LLD §3.3 and §5.2): scope, neighborhood, metric and period live
 * in screen state. Each change asks the server again and only the list below the selectors shows
 * the skeleton: the screen never reloads.
 */
export function LeaderboardsScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const myUserId = useSessionStore((state) => state.user?.id ?? null);

  const [selection, setSelection] = useState<LeaderboardSelection>(INITIAL_LEADERBOARD_SELECTION);
  const [pickerOpen, setPickerOpen] = useState(false);

  const isNeighborhood = selection.scope === 'neighborhood';
  const neighborhoodsQuery = useAllNeighborhoodsQuery(isNeighborhood);
  const neighborhoods = useMemo(() => neighborhoodsQuery.data ?? [], [neighborhoodsQuery.data]);

  // Until the runner picks one, a neighborhood ranking opens on the first by name.
  const effectiveSelection = useMemo<LeaderboardSelection>(
    () =>
      isNeighborhood && selection.neighborhoodId === null && neighborhoods.length > 0
        ? selectNeighborhood(selection, neighborhoods[0]!.id)
        : selection,
    [isNeighborhood, neighborhoods, selection],
  );
  // The only way into P-34 until the neighborhood layer of the map exists (CTZ-95, D-101).
  const selectedNeighborhood = isNeighborhood
    ? neighborhoods.find((item) => item.id === effectiveSelection.neighborhoodId)
    : undefined;
  const request = toLeaderboardRequest(effectiveSelection);
  const leaderboardQuery = useLeaderboardQuery(request);
  const data = leaderboardQuery.data;

  let listState: ListState;
  if (isNeighborhood && request === null) {
    if (neighborhoodsQuery.isError) {
      listState = 'error';
    } else if (neighborhoodsQuery.isSuccess) {
      listState = 'empty';
    } else {
      listState = 'loading';
    }
  } else if (leaderboardQuery.isError) {
    listState = 'error';
  } else if (!data) {
    listState = 'loading';
  } else {
    listState = data.items.length === 0 ? 'empty' : 'ready';
  }

  const retry = () => {
    if (isNeighborhood && neighborhoodsQuery.isError) {
      void neighborhoodsQuery.refetch();
      return;
    }
    void leaderboardQuery.refetch();
  };

  const periodText =
    effectiveSelection.period === 'all'
      ? t('ranking.periodAll')
      : data
        ? formatPeriodRange(data.periodStart, data.periodEnd)
        : '';

  const renderHeader = () => (
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">
        {t('ranking.title')}
      </Text>
      <SegmentedControl
        options={LEADERBOARD_SCOPES}
        value={selection.scope}
        label={formatScopeLabel}
        onChange={(scope) => {
          setPickerOpen(false);
          setSelection((current) => selectScope(current, scope));
        }}
        testID="ranking-scope"
      />
      {isNeighborhood && neighborhoods.length > 0 ? (
        <NeighborhoodPicker
          neighborhoods={neighborhoods}
          selectedId={effectiveSelection.neighborhoodId}
          expanded={pickerOpen}
          onToggle={() => setPickerOpen((open) => !open)}
          onSelect={(id) => {
            setPickerOpen(false);
            setSelection((current) => selectNeighborhood(current, id));
          }}
        />
      ) : null}
      {selectedNeighborhood ? (
        <Button
          label={t('ranking.neighborhood.open')}
          accessibilityLabel={t('ranking.accessibility.openNeighborhood', {
            name: selectedNeighborhood.name,
          })}
          variant="secondary"
          onPress={() => router.push(`/neighborhood/${selectedNeighborhood.id}` as Href)}
          fullWidth
          testID="ranking-open-neighborhood"
        />
      ) : null}
      <MetricChips
        scope={selection.scope}
        value={effectiveSelection.metric}
        onChange={(metric) => setSelection((current) => selectMetric(current, metric))}
      />
      <SegmentedControl
        options={LEADERBOARD_PERIODS}
        value={selection.period}
        label={formatPeriodLabel}
        onChange={(period) => setSelection((current) => selectPeriod(current, period))}
        testID="ranking-period"
      />
      <Text style={styles.periodRange} testID="ranking-period-range">
        {periodText}
      </Text>
    </View>
  );

  const renderEmpty = () => {
    if (listState === 'loading') {
      return <LoadingRows styles={styles} />;
    }
    if (listState === 'error') {
      return (
        <View style={styles.stateBox} testID="ranking-error">
          <Text style={styles.stateTitle}>{t('ranking.error.title')}</Text>
          <Text style={styles.stateBody}>{t('ranking.error.body')}</Text>
        </View>
      );
    }
    return (
      <View style={styles.stateBox} testID="ranking-empty">
        <Svg width={EMPTY_HEXAGON_WIDTH} height={EMPTY_HEXAGON_HEIGHT}>
          <Polygon
            points={hexagonPoints(EMPTY_HEXAGON_WIDTH, EMPTY_HEXAGON_HEIGHT, icon.stroke / 2)}
            fill="none"
            stroke={colors.territory.free}
            strokeWidth={icon.stroke}
            strokeDasharray={`${spacing.xs} ${spacing.xs}`}
            strokeLinejoin="round"
          />
        </Svg>
        <Text style={styles.stateBody}>
          {t(isNeighborhood ? 'ranking.empty.neighborhood' : 'ranking.empty.global')}
        </Text>
      </View>
    );
  };

  const items = listState === 'ready' && data ? data.items : [];
  const metric = data?.metric ?? effectiveSelection.metric;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.runner.id}
        renderItem={({ item }) => (
          <LeaderboardRow
            entry={item}
            metric={metric}
            isMe={item.runner.id === myUserId}
            styles={styles}
          />
        )}
        ListHeaderComponent={renderHeader()}
        ListEmptyComponent={renderEmpty()}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        testID="ranking-list"
      />
      <View style={styles.bottomArea}>
        {listState === 'error' ? (
          <Button
            label={t('ranking.error.retry')}
            onPress={retry}
            fullWidth
            testID="ranking-retry-button"
          />
        ) : listState === 'loading' ? (
          <View style={[styles.meCard, styles.meCardSkeleton]} testID="ranking-me-skeleton" />
        ) : data && shouldShowMyPositionBar(data, myUserId) ? (
          <MyPositionBar me={data.me} metric={metric} styles={styles} />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof createStyles>;

function LeaderboardRow({
  entry,
  metric,
  isMe,
  styles,
}: {
  entry: LeaderboardEntry;
  metric: LeaderboardMetric;
  isMe: boolean;
  styles: Styles;
}): React.JSX.Element {
  const value = formatLeaderboardValue(metric, entry.value);
  const handle = isMe
    ? t('ranking.handleMe', { handle: entry.runner.handle, tag: t('ranking.me.tag') })
    : t('ranking.handle', { handle: entry.runner.handle });
  const label = isMe
    ? t('ranking.accessibility.rowMe', { rank: entry.rank, value })
    : t('ranking.accessibility.row', { rank: entry.rank, handle: entry.runner.handle, value });

  return (
    <View
      style={[styles.row, isMe ? styles.rowMe : undefined]}
      accessible
      accessibilityLabel={label}
      testID={isMe ? 'ranking-row-me' : `ranking-row-${entry.runner.handle}`}
    >
      <RankBadge
        rank={entry.rank}
        onElevated={isMe}
        testID={`ranking-rank-${entry.runner.handle}`}
      />
      <Text style={[styles.rowHandle, isMe ? styles.rowTextMe : undefined]} numberOfLines={1}>
        {handle}
      </Text>
      <Text style={[styles.rowValue, isMe ? styles.rowTextMe : undefined]}>{value}</Text>
    </View>
  );
}

function MyPositionBar({
  me,
  metric,
  styles,
}: {
  me: LeaderboardPosition | null;
  metric: LeaderboardMetric;
  styles: Styles;
}): React.JSX.Element {
  if (me === null) {
    return (
      <View style={styles.meCard} accessible testID="ranking-me-bar">
        <Text style={styles.meLabel}>{t('ranking.me.title')}</Text>
        <Text style={styles.meNone}>{t('ranking.me.none')}</Text>
      </View>
    );
  }
  const value = formatLeaderboardValue(metric, me.value);
  const rank = t('ranking.me.rank', { rank: me.rank });
  return (
    <View
      style={[styles.meCard, styles.meCardRanked]}
      accessible
      accessibilityLabel={t('ranking.accessibility.me', { rank, value })}
      testID="ranking-me-bar"
    >
      <View style={styles.meTexts}>
        <Text style={styles.meLabel}>{t('ranking.me.title')}</Text>
        <Text style={styles.meRank}>{rank}</Text>
      </View>
      <Text style={styles.meValue}>{value}</Text>
    </View>
  );
}

const SKELETON_WIDTHS = ['34%', '41%', '48%', '37%', '44%', '51%'] as const;

function LoadingRows({ styles }: { styles: Styles }): React.JSX.Element {
  return (
    <View
      accessible
      accessibilityLabel={t('ranking.accessibility.loading')}
      accessibilityState={{ busy: true }}
      testID="ranking-loading"
    >
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.skeletonDot} />
          <View style={[styles.skeletonBar, { width: SKELETON_WIDTHS[index] }]} />
          <View style={[styles.skeletonBar, styles.skeletonValue]} />
        </View>
      ))}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
    },
    header: {
      gap: spacing.sm,
      paddingTop: spacing.lg,
      paddingBottom: spacing.sm,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    periodRange: {
      ...typography.scale.caption,
      color: colors.text.secondary,
      minHeight: typography.lineHeight.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: layout.minTouchTargetSize + spacing.sm,
      paddingHorizontal: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border.subtle,
    },
    rowMe: {
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.brand.primary,
      borderRadius: radius.md,
    },
    rowHandle: {
      ...typography.scale.body,
      color: colors.text.primary,
      flex: 1,
    },
    rowValue: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    rowTextMe: {
      ...typography.font.bold,
    },
    stateBox: {
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.xxl,
      paddingHorizontal: spacing.lg,
    },
    stateTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
      textAlign: 'center',
    },
    stateBody: {
      ...typography.scale.body,
      color: colors.text.secondary,
      textAlign: 'center',
    },
    bottomArea: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
    },
    meCard: {
      minHeight: layout.minTouchTargetSize + spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.elevated,
      flexWrap: 'wrap',
    },
    meCardRanked: {
      borderColor: colors.brand.primary,
    },
    meCardSkeleton: {
      borderWidth: 0,
    },
    meTexts: {
      flex: 1,
    },
    meLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
      width: '100%',
    },
    meRank: {
      ...typography.scale.titleMd,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    meNone: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    meValue: {
      ...typography.scale.body,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    skeletonDot: {
      width: spacing.xl,
      height: spacing.xl,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
    },
    skeletonBar: {
      height: spacing.md,
      borderRadius: radius.sm,
      backgroundColor: colors.background.elevated,
    },
    skeletonValue: {
      width: spacing.xxl + spacing.lg,
      marginLeft: 'auto',
    },
  });
}
