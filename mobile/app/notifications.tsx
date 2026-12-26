import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getUserErrorMessage,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUnreadNotificationsCountQuery,
  type NotificationResponse,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card, SkeletonCardList, TopProgressBar } from '@/components';
import { NotificationCard, resolveNotificationTarget } from '@/feed';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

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

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      <Button
        label={t('notifications.back')}
        variant="ghost"
        onPress={() => router.back()}
        testID="notifications-back-button"
      />
      <Text style={styles.screenHeading}>{t('notifications.title')}</Text>
      <Text style={styles.subtitleText} testID="notifications-unread-subtitle">
        {unreadCount > 0
          ? t('notifications.unreadSubtitle', { count: unreadCount })
          : t('notifications.allReadSubtitle')}
      </Text>

      {actionError ? (
        <AuthBanner message={actionError} tone="error" testID="notifications-action-error" />
      ) : null}

      <Button
        label={t('notifications.markAllRead')}
        variant="secondary"
        onPress={() => void handleMarkAllRead()}
        loading={markAllReadMutation.isPending}
        disabled={unreadCount === 0 || markAllReadMutation.isPending}
        fullWidth
        testID="notifications-read-all-button"
      />
    </View>
  );

  const renderEmpty = () => {
    if (notificationsQuery.isPending) {
      return (
        <SkeletonCardList
          count={4}
          accessibilityLabel={t('notifications.loading')}
          testID="notifications-loading"
        />
      );
    }

    if (notificationsQuery.isError) {
      return (
        <Card style={styles.stateCard} testID="notifications-error">
          <AuthBanner message={getUserErrorMessage(notificationsQuery.error)} tone="error" />
          <Button
            label={t('notifications.retry')}
            onPress={() => void notificationsQuery.refetch()}
            fullWidth
            testID="notifications-retry-button"
          />
        </Card>
      );
    }

    return (
      <Card style={styles.stateCard} testID="notifications-empty">
        <Text style={styles.emptyTitle}>{t('notifications.emptyTitle')}</Text>
        <Text style={styles.secondaryText}>{t('notifications.emptySubtitle')}</Text>
      </Card>
    );
  };

  const renderFooter = () => {
    if (!notificationsQuery.hasNextPage) {
      return null;
    }

    return (
      <View style={styles.footerBox}>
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
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <TopProgressBar visible={notificationsQuery.isFetching} testID="notifications-top-progress" />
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
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderFooter}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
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
      gap: spacing.sm,
      marginBottom: spacing.md,
      alignItems: 'flex-start',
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
