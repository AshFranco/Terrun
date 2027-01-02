import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NotificationResponse } from '@/api';
import { Icon } from '@/components';
import { t } from '@/i18n';
import { opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatRecentDateTime } from '@/utils';

import { formatNotificationTypeLabel, notificationTypeIcon } from './labels';

const ICON_CIRCLE = 40;
const ICON_SIZE = 20;
const UNREAD_DOT = 9;

export type NotificationCardProps = {
  notification: NotificationResponse;
  onPress: (notification: NotificationResponse) => void;
  disabled?: boolean;
};

/** One row of P-27. An unread one has a bold title, a dot and the words «Sin leer». */
export function NotificationCard({
  notification,
  onPress,
  disabled = false,
}: NotificationCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isUnread = notification.readAt === null;
  const date = formatRecentDateTime(notification.createdAt);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        formatNotificationTypeLabel(notification.type),
        notification.title,
        notification.body,
        date,
        isUnread ? t('notifications.unreadBadge') : t('notifications.readBadge'),
      ].join('. ')}
      onPress={() => onPress(notification)}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`notification-item-${notification.id}`}
    >
      <View style={styles.icon}>
        <Icon name={notificationTypeIcon(notification.type)} size={ICON_SIZE} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, isUnread && styles.titleUnread]}>{notification.title}</Text>
        <Text style={styles.body}>{notification.body}</Text>
        <Text style={styles.date}>
          {isUnread ? `${date} · ${t('notifications.unreadBadge')}` : date}
        </Text>
      </View>
      {isUnread ? (
        <View style={styles.dot} testID={`notification-unread-dot-${notification.id}`} />
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    pressed: { opacity: opacity.pressed },
    icon: {
      width: ICON_CIRCLE,
      height: ICON_CIRCLE,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background.elevated,
    },
    texts: { flex: 1 },
    title: { ...typography.scale.body, ...typography.font.medium, color: colors.text.primary },
    titleUnread: { ...typography.font.bold },
    body: { ...typography.scale.bodySm, color: colors.text.secondary },
    date: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
      marginTop: spacing.xs,
    },
    dot: {
      width: UNREAD_DOT,
      height: UNREAD_DOT,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
      marginTop: spacing.sm - 1,
    },
  });
}
