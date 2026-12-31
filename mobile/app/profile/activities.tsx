import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getUserErrorMessage,
  useMyActivitiesQuery,
  type ActivityHistoryFilters,
  type ActivityType,
} from '@/api';
import {
  ActivityListItemCard,
  buildHistoryFilters,
  ChoiceChips,
  type ChoiceOption,
  type HistoryFilterErrors,
} from '@/activities';
import { AuthBanner } from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import { getActivityUploadQueue, PendingUploadsCard, usePendingUploads } from '@/recording/upload';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

const TYPE_FILTER_ALL = 'all';
type TypeFilterValue = ActivityType | typeof TYPE_FILTER_ALL;

const ACTIVITY_TYPES: readonly ActivityType[] = ['run', 'jog', 'walk'];

export default function ActivityHistoryScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [typeDraft, setTypeDraft] = useState<TypeFilterValue>(TYPE_FILTER_ALL);
  const [fromDraft, setFromDraft] = useState('');
  const [toDraft, setToDraft] = useState('');
  const [filterErrors, setFilterErrors] = useState<HistoryFilterErrors>({});
  const [appliedFilters, setAppliedFilters] = useState<ActivityHistoryFilters>({});

  const uploads = usePendingUploads(getActivityUploadQueue());
  const query = useMyActivitiesQuery(appliedFilters);
  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  const hasActiveFilters = Object.keys(appliedFilters).length > 0;

  const typeOptions = useMemo<readonly ChoiceOption<TypeFilterValue>[]>(
    () => [
      { value: TYPE_FILTER_ALL, label: t('activities.filters.typeAll') },
      ...ACTIVITY_TYPES.map((type) => ({ value: type, label: t(`activities.types.${type}`) })),
    ],
    [],
  );

  const handleApplyFilters = () => {
    const built = buildHistoryFilters({
      type: typeDraft === TYPE_FILTER_ALL ? null : typeDraft,
      fromText: fromDraft,
      toText: toDraft,
    });
    setFilterErrors(built.errors);
    if (Object.keys(built.errors).length === 0) {
      setAppliedFilters(built.filters);
    }
  };

  const handleClearFilters = () => {
    setTypeDraft(TYPE_FILTER_ALL);
    setFromDraft('');
    setToDraft('');
    setFilterErrors({});
    setAppliedFilters({});
  };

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

  const header = (
    <View style={styles.headerStack}>
      <Text style={styles.title}>{t('activities.history.title')}</Text>
      <Text style={styles.secondaryText}>{t('activities.history.subtitle')}</Text>
      <PendingUploadsCard
        entries={uploads.entries}
        onRetryNow={uploads.retryNow}
        onDiscardFailed={uploads.discardFailed}
      />
      <Card style={styles.filtersCard}>
        <Text style={styles.sectionTitle}>{t('activities.filters.title')}</Text>
        <ChoiceChips
          label={t('activities.filters.typeLabel')}
          options={typeOptions}
          value={typeDraft}
          onChange={setTypeDraft}
          testIDPrefix="history-type"
        />
        <TextField
          testID="history-from-input"
          label={t('activities.filters.dateFromLabel')}
          placeholder={t('activities.filters.datePlaceholder')}
          value={fromDraft}
          onChangeText={setFromDraft}
          maxLength={10}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="numbers-and-punctuation"
          errorText={filterErrors.from}
        />
        <TextField
          testID="history-to-input"
          label={t('activities.filters.dateToLabel')}
          placeholder={t('activities.filters.datePlaceholder')}
          value={toDraft}
          onChangeText={setToDraft}
          maxLength={10}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="numbers-and-punctuation"
          errorText={filterErrors.to}
        />
        <Button
          label={t('activities.filters.applyButton')}
          onPress={handleApplyFilters}
          fullWidth
          testID="history-apply-button"
        />
        <Button
          label={t('activities.filters.clearButton')}
          variant="ghost"
          onPress={handleClearFilters}
          fullWidth
          testID="history-clear-button"
        />
      </Card>
    </View>
  );

  const footer = (() => {
    if (query.isFetchNextPageError) {
      return (
        <View style={styles.footerStack}>
          <AuthBanner message={t('activities.history.loadMoreError')} tone="error" />
          <Button
            label={t('activities.history.retry')}
            variant="secondary"
            onPress={() => void query.fetchNextPage()}
            fullWidth
            testID="history-load-more-retry"
          />
        </View>
      );
    }
    if (query.isFetchingNextPage) {
      return (
        <View style={styles.footerStack} testID="history-loading-more">
          <ActivityIndicator size="small" color={colors.brand.primary} />
          <Text style={styles.secondaryText}>{t('activities.history.loadingMore')}</Text>
        </View>
      );
    }
    if (query.hasNextPage) {
      return (
        <View style={styles.footerStack}>
          <Button
            label={t('activities.history.loadMore')}
            variant="secondary"
            onPress={() => void query.fetchNextPage()}
            fullWidth
            testID="history-load-more-button"
          />
        </View>
      );
    }
    if (items.length > 0) {
      return (
        <View style={styles.footerStack}>
          <Text style={styles.secondaryText} testID="history-end-of-list">
            {t('activities.history.endOfList')}
          </Text>
        </View>
      );
    }
    return null;
  })();

  const body = (() => {
    if (query.isPending) {
      return (
        <View style={styles.centeredBox} testID="history-loading">
          <ActivityIndicator size="large" color={colors.brand.primary} />
          <Text style={styles.secondaryText}>{t('activities.history.loading')}</Text>
        </View>
      );
    }
    if (query.isError && items.length === 0) {
      return (
        <Card style={styles.messageCard} testID="history-error">
          <AuthBanner message={getUserErrorMessage(query.error)} tone="error" />
          <Button
            label={t('activities.history.retry')}
            onPress={() => void query.refetch()}
            fullWidth
            testID="history-retry-button"
          />
        </Card>
      );
    }
    return null;
  })();

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ActivityListItemCard activity={item} onPress={handleOpenActivity} />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={styles.headerWrapper}
        ListEmptyComponent={
          query.isSuccess ? (
            <Card style={styles.messageCard} testID="history-empty">
              <Text style={styles.secondaryText}>
                {hasActiveFilters
                  ? t('activities.history.emptyFiltered')
                  : t('activities.history.emptyAll')}
              </Text>
            </Card>
          ) : (
            body
          )
        }
        ListFooterComponent={footer}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      />
      <View style={styles.backBar}>
        <Button
          label={t('activityHistory.backToProfile')}
          variant="ghost"
          onPress={() => router.replace('/(tabs)/profile')}
          fullWidth
          testID="history-back-button"
        />
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    listContent: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    headerWrapper: {
      marginBottom: spacing.md,
    },
    headerStack: {
      gap: spacing.md,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    filtersCard: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    separator: {
      height: spacing.sm,
    },
    centeredBox: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xl,
      gap: spacing.md,
    },
    messageCard: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    footerStack: {
      paddingVertical: spacing.md,
      alignItems: 'center',
      gap: spacing.sm,
    },
    backBar: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
  });
}
