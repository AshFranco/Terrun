import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NotificationResponse } from '@/api';
import { Card } from '@/components';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime } from '@/utils';

import { formatNotificationTypeLabel } from './labels';

export type NotificationCardProps = {
  notification: NotificationResponse;
  onPress: (notification: NotificationResponse) => void;
  disabled?: boolean;
};

export function NotificationCard({
  notification,
  onPress,
  disabled = false,
}: NotificationCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isUnread = notification.readAt === null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${notification.title}. ${
        isUnread ? t('notifications.unreadBadge') : t('notifications.readBadge')
      }`}
      onPress={() => onPress(notification)}
      disabled={disabled}
      style={styles.pressable}
      testID={`notification-item-${notification.id}`}
    >
      <Card style={[styles.card, isUnread ? styles.unreadCard : undefined]}>
        <View style={styles.topRow}>
          <View style={styles.typeRow}>
            {isUnread ? (
              <View
                style={styles.unreadDot}
                testID={`notification-unread-dot-${notification.id}`}
              />
            ) : null}
            <Text style={styles.typeLabel}>{formatNotificationTypeLabel(notification.type)}</Text>
          </View>
          <Text style={styles.statusText}>
            {isUnread ? t('notifications.unreadBadge') : t('notifications.readBadge')}
          </Text>
        </View>

        <Text style={styles.titleText}>{notification.title}</Text>
        <Text style={styles.bodyText}>{notification.body}</Text>
        <Text style={styles.timestampText}>{formatActivityDateTime(notification.createdAt)}</Text>
      </Card>
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    pressable: {
      minHeight: layout.minTouchTargetSize,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    unreadCard: {
      borderColor: colors.brand.primary,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    typeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    typeLabel: {
      ...typography.scale.caption,
      color: colors.brand.primary,
    },
    statusText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    titleText: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    bodyText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    timestampText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.muted,
      paddingTop: spacing.xs,
    },
  });
}
