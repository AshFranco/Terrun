import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoiceChips } from '@/activities';
import {
  getUserErrorMessage,
  isValidActivityId,
  useFeedQuery,
  useUnreadNotificationsCountQuery,
  type FeedItem,
  type FeedScope,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { FeedItemCard } from '@/feed';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function FeedScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [scope, setScope] = useState<FeedScope>('community');
  const feedQuery = useFeedQuery(scope);
  const unreadQuery = useUnreadNotificationsCountQuery();

  const items = useMemo<FeedItem[]>(
    () => feedQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [feedQuery.data],
  );

  const unreadCount = unreadQuery.data?.count ?? 0;

  const handleLoadMore = () => {
    if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
      void feedQuery.fetchNextPage();
    }
  };

  const handleOpenActivity = (activityId: string) => {
    if (!isValidActivityId(activityId)) {
      return;
    }
    router.push({ pathname: '/activity/[id]', params: { id: activityId, from: 'feed' } });
  };

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      <View style={styles.headerTopRow}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.screenHeading}>{t('screens.feed.title')}</Text>
          <Text style={styles.subtitleText}>{t('feed.subtitle')}</Text>
        </View>
      </View>

      <Button
        label={
          unreadCount > 0
            ? t('feed.notificationsButtonWithCount', { count: unreadCount })
            : t('feed.notificationsButton')
        }
        variant="secondary"
        onPress={() => router.push('/notifications' as Href)}
        fullWidth
        testID="feed-notifications-button"
      />
      <Button
        label={t('feed.searchButton')}
        variant="secondary"
        onPress={() => router.push('/search' as Href)}
        fullWidth
        testID="feed-search-button"
      />
      <ChoiceChips
        label={t('feed.scope.label')}
        options={[
          { value: 'community', label: t('feed.scope.community') },
          { value: 'following', label: t('feed.scope.following') },
        ]}
        value={scope}
        onChange={setScope}
        testIDPrefix="feed-scope"
      />
    </View>
  );

  const renderEmpty = () => {
    if (feedQuery.isPending) {
      return (
        <View style={styles.centeredBox} testID="feed-loading">
          <ActivityIndicator size="large" color={colors.brand.primary} />
          <Text style={styles.secondaryText}>{t('feed.loading')}</Text>
        </View>
      );
    }

    if (feedQuery.isError) {
      return (
        <Card style={styles.stateCard} testID="feed-error">
          <AuthBanner message={getUserErrorMessage(feedQuery.error)} tone="error" />
          <Button
            label={t('feed.retry')}
            onPress={() => void feedQuery.refetch()}
            fullWidth
            testID="feed-retry-button"
          />
        </Card>
      );
    }

    return (
      <Card style={styles.stateCard} testID="feed-empty">
        <Text style={styles.emptyTitle}>{t('feed.emptyTitle')}</Text>
        <Text style={styles.secondaryText}>
          {t(scope === 'following' ? 'feed.emptyFollowing' : 'feed.emptySubtitle')}
        </Text>
      </Card>
    );
  };

  const renderFooter = () => {
    if (!feedQuery.hasNextPage) {
      return null;
    }

    return (
      <View style={styles.footerBox}>
        <Button
          label={feedQuery.isFetchingNextPage ? t('feed.loadingMore') : t('feed.loadMore')}
          variant="secondary"
          onPress={handleLoadMore}
          loading={feedQuery.isFetchingNextPage}
          fullWidth
          testID="feed-load-more-button"
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <FeedItemCard
            item={item}
            onOpenActivity={handleOpenActivity}
            onOpenRunner={(id) => router.push(`/user/${id}` as Href)}
          />
        )}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderFooter}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        refreshing={feedQuery.isRefetching && !feedQuery.isFetchingNextPage}
        onRefresh={() => {
          void feedQuery.refetch();
          void unreadQuery.refetch();
        }}
        testID="feed-list"
      />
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
      paddingBottom: spacing.xxl,
    },
    headerBlock: {
      gap: spacing.md,
      marginBottom: spacing.md,
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    headerTitleCol: {
      flex: 1,
      gap: spacing.xs,
    },
    screenHeading: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitleText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    separator: {
      height: spacing.md,
    },
    centeredBox: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      gap: spacing.md,
    },
    stateCard: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    emptyTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    footerBox: {
      marginTop: spacing.md,
    },
  });
}
