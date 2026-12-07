import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ActivityListItem } from '@/api';
import { Card } from '@/components';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import {
  formatActivityDateTime,
  formatDistanceKm,
  formatDuration,
  formatPaceMinPerKm,
} from '@/utils';

import { activityDisplayTitle, activityStatusLabel, activityTypeLabel } from './labels';

export type ActivityListItemCardProps = {
  activity: ActivityListItem;
  onPress: (activityId: string) => void;
};

export function ActivityListItemCard({
  activity,
  onPress,
}: ActivityListItemCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const title = activityDisplayTitle(activity);
  const noValue = t('activities.noValue');
  const isProcessed = activity.status === 'processed';

  return (
    <Card
      testID={`activity-item-${activity.id}`}
      onPress={() => onPress(activity.id)}
      accessibilityLabel={t('activities.history.openDetail', { title })}
      style={styles.card}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {!isProcessed ? (
          <View style={styles.statusBadge}>
            <Text style={styles.statusBadgeText}>{activityStatusLabel(activity.status)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.caption}>
        {activityTypeLabel(activity.type)} · {formatActivityDateTime(activity.startedAt)}
      </Text>
      <View style={styles.metricsRow}>
        <Text style={styles.metric}>
          {activity.distanceM === null ? noValue : formatDistanceKm(activity.distanceM)}
        </Text>
        <Text style={styles.metric}>
          {activity.movingTimeS === null ? noValue : formatDuration(activity.movingTimeS)}
        </Text>
        <Text style={styles.metric}>{formatPaceMinPerKm(activity.avgPaceSPerKm)}</Text>
      </View>
      {activity.newZones > 0 ? (
        <Text style={styles.caption}>
          {t('activities.history.newZonesLine', { count: activity.newZones })}
        </Text>
      ) : null}
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
      flex: 1,
    },
    statusBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.primary,
    },
    statusBadgeText: {
      ...typography.scale.caption,
      color: colors.text.primary,
    },
    caption: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    metricsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    metric: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
  });
}
