import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import {
  getUserErrorMessage,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUnreadNotificationsCountQuery,
  type NotificationResponse,
} from '@/api';
import { Button, EmptyState, Notice, PageScreen, Skeleton } from '@/components';
import { NotificationCard, resolveNotificationTarget } from '@/feed';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const SKELETON_ROWS = [0, 1, 2, 3, 4];

/** P-27. */
export default function NotificationsScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const notificationsQuery = useNotificationsQuery();
  const unreadQuery = useUnreadNotificationsCountQuery();
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllReadMutation = useMarkAllNotificationsReadMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const items = useMemo<NotificationResponse[]>(
    () => notificationsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [notificationsQuery.data],
  );

  const unreadCount =
    unreadQuery.data?.count ?? items.filter((item) => item.readAt === null).length;

  const handleLoadMore = () => {
    if (notificationsQuery.hasNextPage && !notificationsQuery.isFetchingNextPage) {
      void notificationsQuery.fetchNextPage();
    }
  };

  const handlePressNotification = async (notification: NotificationResponse) => {
    setActionError(null);

    if (notification.readAt === null) {
      try {
        await markReadMutation.mutateAsync(notification.id);
      } catch (error) {
        setActionError(getUserErrorMessage(error));
        return;
      }
    }

    const target = resolveNotificationTarget(notification);
    if (!target) {
      return;
    }

    // `/zone/[h3]` (P-13) lands with CTZ-44 (#181); `target.pathname` is strictly UUID- or H3-validated.
    router.push(target.pathname as Href);
  };

  const handleMarkAllRead = async () => {
    setActionError(null);
    try {
      await markAllReadMutation.mutateAsync();
    } catch (error) {
      setActionError(getUserErrorMessage(error));
    }
  };

  const empty = (() => {
    if (notificationsQuery.isPending) {
      return (
        <View
          accessible
          accessibilityLabel={t('notifications.loading')}
          testID="notifications-loading"
        >
          {SKELETON_ROWS.map((row) => (
            <View key={row} style={styles.skeletonRow}>
              <Skeleton width={SKELETON_ICON} height={SKELETON_ICON} borderRadius={radius.full} />
              <View style={styles.skeletonLines}>
                <Skeleton width="50%" height={14} />
                <Skeleton width="90%" height={12} />
              </View>
            </View>
          ))}
        </View>
      );
    }
    if (notificationsQuery.isError) {
      return (
        <EmptyState
          icon="alert-circle"
          title={t('notifications.loadError')}
          message={getUserErrorMessage(notificationsQuery.error)}
          testID="notifications-error"
        >
          <Button
            label={t('notifications.retry')}
            onPress={() => void notificationsQuery.refetch()}
            fullWidth
            testID="notifications-retry-button"
          />
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon="bell"
        title={t('notifications.emptyTitle')}
        message={t('notifications.emptySubtitle')}
        testID="notifications-empty"
      />
    );
  })();

  const unreadText =
    unreadCount === 0
      ? t('notifications.allReadSubtitle')
      : unreadCount === 1
        ? t('notifications.unreadSubtitleOne')
        : t('notifications.unreadSubtitle', { count: unreadCount });

  return (
    <PageScreen
      title={t('notifications.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/feed'))}
      backLabel={t('notifications.back')}
      backTestID="notifications-back-button"
      scrolls={false}
    >
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationCard
            notification={item}
            onPress={(notification) => void handlePressNotification(notification)}
            disabled={markReadMutation.isPending || markAllReadMutation.isPending}
          />
        )}
        ListHeaderComponent={
          items.length > 0 ? (
            <View>
              <View style={styles.header}>
                <Text style={styles.unreadText} testID="notifications-unread-subtitle">
                  {unreadText}
                </Text>
                {unreadCount > 0 ? (
                  <View style={styles.markAll}>
                    <Button
                      label={t('notifications.markAllShort')}
                      accessibilityLabel={t('notifications.markAllRead')}
                      variant="ghost"
                      tone="neutral"
                      onPress={() => void handleMarkAllRead()}
                      loading={markAllReadMutation.isPending}
                      testID="notifications-read-all-button"
                    />
                  </View>
                ) : null}
              </View>
              {actionError ? (
                <Notice
                  icon="alert-circle"
                  tone="error"
                  message={actionError}
                  isAlert
                  testID="notifications-action-error"
                />
              ) : null}
            </View>
          ) : null
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          notificationsQuery.hasNextPage ? (
            <Button
              label={
                notificationsQuery.isFetchingNextPage
                  ? t('notifications.loadingMore')
                  : t('notifications.loadMore')
              }
              variant="secondary"
              onPress={handleLoadMore}
              loading={notificationsQuery.isFetchingNextPage}
              fullWidth
              testID="notifications-load-more-button"
            />
          ) : null
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        refreshing={notificationsQuery.isRefetching && !notificationsQuery.isFetchingNextPage}
        onRefresh={() => {
          void notificationsQuery.refetch();
          void unreadQuery.refetch();
        }}
        testID="notifications-list"
      />
    </PageScreen>
  );
}

const SKELETON_ICON = 40;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    list: { flex: 1 },
    listContent: {
      flexGrow: 1,
      paddingHorizontal: spacing.xl,
      paddingBottom: spacing.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      minHeight: layout.minTouchTargetSize,
    },
    // The word lines up with the edge of the rows, not the touch area of the button.
    markAll: { marginRight: -(spacing.md + 2) },
    unreadText: { ...typography.scale.body, color: colors.text.secondary, flexShrink: 1 },
    separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border.subtle },
    skeletonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    skeletonLines: { flex: 1, gap: spacing.sm },
  });
}
