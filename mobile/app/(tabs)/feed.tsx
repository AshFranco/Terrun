import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import {
  getUserErrorMessage,
  isValidActivityId,
  useFeedQuery,
  useUnreadNotificationsCountQuery,
  type FeedItem,
} from '@/api';
import { Button, Card, EmptyState, IconButton, PageScreen, Skeleton } from '@/components';
import { FeedItemCard } from '@/feed';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const SKELETON_CARDS = [0, 1, 2];
const MAX_BADGE_COUNT = 99;

/** P-14. */
export default function FeedScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const feedQuery = useFeedQuery();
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
    if (isValidActivityId(activityId)) {
      router.push({ pathname: '/activity/[id]', params: { id: activityId, from: 'feed' } });
    }
  };

  const empty = (() => {
    if (feedQuery.isPending) {
      return (
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('feed.loading')}
          testID="feed-loading"
        >
          {SKELETON_CARDS.map((card) => (
            <Card key={card} style={styles.skeletonCard}>
              <View style={styles.skeletonHeader}>
                <Skeleton
                  width={SKELETON_AVATAR}
                  height={SKELETON_AVATAR}
                  borderRadius={radius.full}
                />
                <View style={styles.skeletonLines}>
                  <Skeleton width="80%" height={14} />
                  <Skeleton width="45%" height={11} />
                </View>
              </View>
              <Skeleton height={96} borderRadius={radius.md} />
            </Card>
          ))}
        </View>
      );
    }
    if (feedQuery.isError) {
      return (
        <EmptyState
          icon="alert-circle"
          title={t('feed.loadError')}
          message={getUserErrorMessage(feedQuery.error)}
          testID="feed-error"
        >
          <Button
            label={t('feed.retry')}
            onPress={() => void feedQuery.refetch()}
            fullWidth
            testID="feed-retry-button"
          />
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon="news"
        title={t('feed.emptyTitle')}
        message={t('feed.emptySubtitle')}
        testID="feed-empty"
      />
    );
  })();

  return (
    <PageScreen
      title={t('tabs.feed')}
      isTab
      scrolls={false}
      headerActions={
        <View>
          <IconButton
            icon="bell"
            label={
              unreadCount > 0
                ? t('feed.notificationsButtonWithCount', { count: unreadCount })
                : t('feed.notificationsButton')
            }
            onPress={() => router.push('/notifications' as Href)}
            testID="feed-notifications-button"
          />
          {unreadCount > 0 ? (
            <View
              style={styles.badge}
              pointerEvents="none"
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
            >
              <Text style={styles.badgeText}>{Math.min(unreadCount, MAX_BADGE_COUNT)}</Text>
            </View>
          ) : null}
        </View>
      }
    >
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <FeedItemCard item={item} onOpenActivity={handleOpenActivity} />}
        ListEmptyComponent={empty}
        ListFooterComponent={
          feedQuery.hasNextPage ? (
            <Button
              label={feedQuery.isFetchingNextPage ? t('feed.loadingMore') : t('feed.loadMore')}
              variant="secondary"
              onPress={handleLoadMore}
              loading={feedQuery.isFetchingNextPage}
              fullWidth
              testID="feed-load-more-button"
            />
          ) : null
        }
        style={styles.list}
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
    </PageScreen>
  );
}

const SKELETON_AVATAR = 42;
const BADGE_SIZE = 18;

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
    skeletonCard: { padding: spacing.md + 2, gap: spacing.md },
    skeletonHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    skeletonLines: { flex: 1, gap: spacing.sm },
    badge: {
      position: 'absolute',
      top: 2,
      right: 2,
      minWidth: BADGE_SIZE,
      height: BADGE_SIZE,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.text.primary,
    },
    badgeText: {
      ...typography.scale.caption,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      lineHeight: BADGE_SIZE,
      color: colors.background.primary,
    },
  });
}
