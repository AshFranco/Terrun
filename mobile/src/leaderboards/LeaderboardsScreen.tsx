import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import {
  useAllNeighborhoodsQuery,
  useLeaderboardQuery,
  usePublicSettingsQuery,
  type LeaderboardEntry,
  type LeaderboardMetric,
} from '@/api';
import { Button } from '@/components';
import { t } from '@/i18n';
import { useSessionStore } from '@/state';
import { icon, layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { MetricTabs, NeighborhoodPicker, SegmentedControl } from './LeaderboardSelectors';
import {
  INITIAL_LEADERBOARD_SELECTION,
  LEADERBOARD_PERIODS,
  LEADERBOARD_SCOPES,
  selectMetric,
  selectNeighborhood,
  selectPeriod,
  selectScope,
  splitPodium,
  toLeaderboardRequest,
  type LeaderboardSelection,
} from './leaderboardSelection';
import {
  formatLeaderboardValue,
  formatMetricHelp,
  formatPeriodLabel,
  formatPeriodRange,
  formatScopeLabel,
} from './leaderboardText';
import { MyPositionCard, MyPositionCardSkeleton } from './MyPositionCard';
import { hexagonPoints, Podium, PodiumSkeleton } from './Podium';

const EMPTY_HEXAGON_HEIGHT = 2 * spacing.xxl;
const EMPTY_HEXAGON_WIDTH = (EMPTY_HEXAGON_HEIGHT * Math.sqrt(3)) / 2;
const SKELETON_WIDTHS: readonly DimensionValue[] = ['34%', '41%', '48%'];

type ListState = 'loading' | 'error' | 'empty' | 'ready';

/**
 * P-23 Rankings v2 (CTZ-45, RF-27, LLD §3.3 and §5.2, D-81). Scope, neighborhood, metric and
 * period live in screen state; each change asks the server again and only the part below the
 * selectors shows the skeleton. Top to bottom: title with Global | Barrio, metric tabs, period,
 * the «Tu puesto» card, the podium (top 3) and the list from the 4th row.
 */
export function LeaderboardsScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const myUserId = useSessionStore((state) => state.user?.id ?? null);

  const [selection, setSelection] = useState<LeaderboardSelection>(INITIAL_LEADERBOARD_SELECTION);
  const [pickerOpen, setPickerOpen] = useState(false);

  const isNeighborhood = selection.scope === 'neighborhood';
  const neighborhoodsQuery = useAllNeighborhoodsQuery(isNeighborhood);
  const neighborhoods = useMemo(() => neighborhoodsQuery.data ?? [], [neighborhoodsQuery.data]);
  const settingsQuery = usePublicSettingsQuery();

  // Until the runner picks one, a neighborhood ranking opens on the first by name.
  const effectiveSelection = useMemo<LeaderboardSelection>(
    () =>
      isNeighborhood && selection.neighborhoodId === null && neighborhoods.length > 0
        ? selectNeighborhood(selection, neighborhoods[0]!.id)
        : selection,
    [isNeighborhood, neighborhoods, selection],
  );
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

  const metric = data?.metric ?? effectiveSelection.metric;
  const periodText =
    effectiveSelection.period === 'all'
      ? t('ranking.periodAll')
      : data
        ? formatPeriodRange(data.periodStart, data.periodEnd)
        : '';
  const help = formatMetricHelp(metric, settingsQuery.data?.territory ?? null);
  const { podium, rest } = splitPodium(listState === 'ready' && data ? data.items : []);

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.titleRow}>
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
          compact
          testID="ranking-scope"
        />
      </View>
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
      <MetricTabs
        scope={selection.scope}
        value={effectiveSelection.metric}
        onChange={(next) => setSelection((current) => selectMetric(current, next))}
      />
      <SegmentedControl
        options={LEADERBOARD_PERIODS}
        value={selection.period}
        label={formatPeriodLabel}
        onChange={(period) => setSelection((current) => selectPeriod(current, period))}
        testID="ranking-period"
      />
      {listState === 'loading' ? (
        <MyPositionCardSkeleton />
      ) : listState === 'error' ? null : (
        <MyPositionCard me={data?.me ?? null} metric={metric} periodText={periodText} help={help} />
      )}
      {podium.length > 0 ? <Podium items={podium} metric={metric} myUserId={myUserId} /> : null}
    </View>
  );

  const renderEmpty = () => {
    if (listState === 'ready') {
      return null;
    }
    if (listState === 'loading') {
      return <LoadingState styles={styles} />;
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <FlatList
        data={rest}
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
      {listState === 'error' ? (
        <View style={styles.bottomArea}>
          <Button
            label={t('ranking.error.retry')}
            onPress={retry}
            fullWidth
            testID="ranking-retry-button"
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof createStyles>;

/**
 * A row from the 4th place on: number, handle and value. The runner's own row (when outside the
 * podium) sits on `elevated` and says «(tú)», so it does not rely on the background alone.
 */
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
      <Text style={[styles.rowRank, isMe ? styles.rowRankMe : undefined]}>{entry.rank}</Text>
      <Text style={[styles.rowHandle, isMe ? styles.rowTextMe : undefined]} numberOfLines={1}>
        {handle}
      </Text>
      <Text style={[styles.rowValue, isMe ? styles.rowTextMe : undefined]}>{value}</Text>
    </View>
  );
}

/** Loading below the card: the podium hexagons and three rows, while the selectors stay usable. */
function LoadingState({ styles }: { styles: Styles }): React.JSX.Element {
  return (
    <View
      accessible
      accessibilityLabel={t('ranking.accessibility.loading')}
      accessibilityState={{ busy: true }}
      testID="ranking-loading"
    >
      <PodiumSkeleton />
      {SKELETON_WIDTHS.map((width, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.skeletonDot} />
          <View style={[styles.skeletonBar, { width }]} />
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
      gap: spacing.md,
      paddingTop: spacing.lg,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
      flex: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: layout.minTouchTargetSize + spacing.sm,
      paddingHorizontal: spacing.xs,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.subtle,
    },
    rowMe: {
      backgroundColor: colors.background.elevated,
      borderRadius: radius.md,
      borderBottomColor: 'transparent',
    },
    rowRank: {
      ...typography.scale.body,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
      width: spacing.xxl,
      textAlign: 'center',
    },
    rowRankMe: {
      color: colors.text.primary,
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
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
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
