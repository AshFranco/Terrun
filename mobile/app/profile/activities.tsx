import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { getUserErrorMessage, useMyActivitiesQuery } from '@/api';
import {
  ActivityListItemCard,
  buildHistoryFilters,
  describeHistoryFilters,
  HistoryFiltersSheet,
  NO_HISTORY_FILTERS,
} from '@/activities';
import { Button, EmptyState, IconButton, Notice, PageScreen, Skeleton } from '@/components';
import { t } from '@/i18n';
import { getActivityUploadQueue, PendingUploadsCard, usePendingUploads } from '@/recording/upload';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const SKELETON_CARDS = [0, 1, 2, 3];

/** P-10. */
export default function ActivityHistoryScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [filters, setFilters] = useState(NO_HISTORY_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const appliedFilters = useMemo(() => buildHistoryFilters(filters).filters, [filters]);
  const filtersText = describeHistoryFilters(filters);

  const uploads = usePendingUploads(getActivityUploadQueue());
  const query = useMyActivitiesQuery(appliedFilters);
  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);

  const handleOpenActivity = useCallback(
    (activityId: string) => {
      router.push({ pathname: '/activity/[id]', params: { id: activityId, from: 'history' } });
    },
    [router],
  );

  const handleEndReached = () => {
    if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
      void query.fetchNextPage();
    }
  };

  const footer = (() => {
    if (query.isFetchNextPageError) {
      return (
        <Notice
          icon="alert-circle"
          tone="error"
          message={t('activities.history.loadMoreError')}
          action={{
            label: t('activities.history.retry'),
            onPress: () => void query.fetchNextPage(),
            testID: 'history-load-more-retry',
          }}
        />
      );
    }
    if (query.isFetchingNextPage) {
      return (
        <View
          style={styles.footer}
          accessible
          accessibilityLabel={t('activities.history.loadingMore')}
          testID="history-loading-more"
        >
          <ActivityIndicator color={colors.text.secondary} />
        </View>
      );
    }
    if (query.hasNextPage) {
      return (
        <Button
          label={t('activities.history.loadMore')}
          variant="secondary"
          onPress={() => void query.fetchNextPage()}
          fullWidth
          testID="history-load-more-button"
        />
      );
    }
    return items.length > 0 ? (
      <Text style={styles.endText} testID="history-end-of-list">
        {t('activities.history.endOfList')}
      </Text>
    ) : null;
  })();

  const empty = (() => {
    if (query.isPending) {
      return (
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('activities.history.loading')}
          testID="history-loading"
        >
          {SKELETON_CARDS.map((card) => (
            <Skeleton key={card} height={116} borderRadius={radius.tile} />
          ))}
        </View>
      );
    }
    if (query.isError) {
      return (
        <EmptyState
          icon="alert-circle"
          title={t('activities.history.loadError')}
          message={getUserErrorMessage(query.error)}
          testID="history-error"
        >
          <Button
            label={t('activities.history.retry')}
            onPress={() => void query.refetch()}
            fullWidth
            testID="history-retry-button"
          />
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon={filtersText ? 'search' : 'run'}
        title={t(
          filtersText ? 'activities.history.emptyFilteredTitle' : 'activities.history.emptyTitle',
        )}
        message={t(
          filtersText ? 'activities.history.emptyFiltered' : 'activities.history.emptyAll',
        )}
        testID="history-empty"
      />
    );
  })();

  return (
    <PageScreen
      title={t('activities.history.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
      backLabel={t('activityHistory.backToProfile')}
      backTestID="history-back-button"
      headerActions={
        <IconButton
          icon="adjustments"
          label={
            filtersText
              ? `${t('activities.filters.openAction')}. ${filtersText}`
              : t('activities.filters.openAction')
          }
          onPress={() => setIsFilterOpen(true)}
          testID="history-filters-button"
        />
      }
      scrolls={false}
    >
      {filtersText ? (
        <View style={styles.filters}>
          <Text style={styles.filtersText} testID="history-active-filters">
            {filtersText}
          </Text>
          <Button
            label={t('activities.filters.clearButton')}
            variant="ghost"
            tone="neutral"
            onPress={() => setFilters(NO_HISTORY_FILTERS)}
            testID="history-remove-filters"
          />
        </View>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ActivityListItemCard activity={item} onPress={handleOpenActivity} />
        )}
        ListHeaderComponent={
          <PendingUploadsCard
            entries={uploads.entries}
            onRetryNow={uploads.retryNow}
            onDiscardFailed={uploads.discardFailed}
          />
        }
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        style={styles.list}
        contentContainerStyle={styles.listContent}
      />
      <HistoryFiltersSheet
        isOpen={isFilterOpen}
        value={filters}
        onApply={(next) => {
          setFilters(next);
          setIsFilterOpen(false);
        }}
        onClose={() => setIsFilterOpen(false)}
      />
    </PageScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    list: { flex: 1 },
    listContent: {
      flexGrow: 1,
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
    },
    loading: { gap: spacing.md },
    footer: { paddingVertical: spacing.md },
    endText: {
      ...typography.scale.bodySm,
      color: colors.text.secondary,
      textAlign: 'center',
      paddingVertical: spacing.sm,
    },
    filters: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    filtersText: { ...typography.scale.bodySm, color: colors.text.secondary, flex: 1 },
  });
}
