import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ActivityListItem } from '@/api';
import { Card, Chip, Icon } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime, formatClock, formatDistanceKm, formatPaceMinPerKm } from '@/utils';

import { activityDisplayTitle, activityStatusLabel, activityTypeLabel } from './labels';

export type ActivityListItemCardProps = {
  activity: ActivityListItem;
  onPress: (activityId: string) => void;
};

/** One activity of the history: the distance first, and the zones it gave after. */
export function ActivityListItemCard({
  activity,
  onPress,
}: ActivityListItemCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const title = activityDisplayTitle(activity);
  const noValue = t('activities.noValue');
  const isProcessed = activity.status === 'processed';
  // A title of the runner does not say what kind of activity it was.
  const hasOwnTitle = Boolean(activity.title?.trim());
  const [distance, unit] =
    activity.distanceM === null ? [noValue] : formatDistanceKm(activity.distanceM).split(' ');

  return (
    <Card
      testID={`activity-item-${activity.id}`}
      onPress={() => onPress(activity.id)}
      accessibilityLabel={t('activities.history.openDetail', { title })}
      style={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.names}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.date}>
            {hasOwnTitle ? `${activityTypeLabel(activity.type)} · ` : ''}
            {formatActivityDateTime(activity.startedAt)}
          </Text>
        </View>
        <Icon name="chevron-right" color={colors.text.secondary} />
      </View>
      <View style={styles.metrics}>
        <Text style={styles.distance}>
          {distance}
          {unit ? <Text style={styles.unit}> {unit}</Text> : null}
        </Text>
        <Text style={styles.metric}>
          {activity.movingTimeS === null ? noValue : formatClock(activity.movingTimeS)}
        </Text>
        <Text style={styles.metric}>{formatPaceMinPerKm(activity.avgPaceSPerKm)}</Text>
      </View>
      {activity.newZones > 0 || !isProcessed ? (
        <View style={styles.chips}>
          {activity.newZones > 0 ? (
            <Chip
              icon="flag"
              label={
                activity.newZones === 1
                  ? t('activities.history.newZoneLine')
                  : t('activities.history.newZonesLine', { count: activity.newZones })
              }
            />
          ) : null}
          {!isProcessed ? (
            <Chip
              icon="alert-circle"
              variant="outline"
              label={activityStatusLabel(activity.status)}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const DISTANCE_SIZE = { fontSize: 24, lineHeight: 28 } as const;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.md,
      gap: spacing.sm,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    names: { flex: 1 },
    title: { ...typography.scale.titleMd, color: colors.text.primary },
    date: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    metrics: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: spacing.lg,
    },
    distance: {
      ...typography.font.extrabold,
      ...typography.tabularNumbers,
      ...DISTANCE_SIZE,
      color: colors.text.primary,
    },
    unit: { ...typography.font.medium, fontSize: typography.size.sm },
    metric: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
}
