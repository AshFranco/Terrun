import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { activityTypeLabel } from '@/activities';
import { isValidActivityId, type FeedItem } from '@/api';
import { Card } from '@/components';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import {
  formatActivityDateTime,
  formatDistanceKm,
  formatDuration,
  formatPaceMinPerKm,
} from '@/utils';

import { formatFeedHeadline, formatFeedKindBadge, formatFeedRoutePrivacy } from './labels';

export type FeedItemCardProps = {
  item: FeedItem;
  onOpenActivity?: (activityId: string) => void;
  onOpenRunner?: (userId: string) => void;
};

export function FeedItemCard({
  item,
  onOpenActivity,
  onOpenRunner,
}: FeedItemCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const activity = item.activity;
  const canOpenActivity =
    Boolean(onOpenActivity) && activity !== null && isValidActivityId(activity.id);

  return (
    <Card style={styles.card} testID={`feed-item-${item.id}`}>
      <View style={styles.topRow}>
        <View style={styles.kindBadge}>
          <Text style={styles.kindBadgeText}>{formatFeedKindBadge(item.kind)}</Text>
        </View>
        <Text style={styles.timestampText}>{formatActivityDateTime(item.occurredAt)}</Text>
      </View>

      <Text
        style={styles.headlineText}
        onPress={onOpenRunner ? () => onOpenRunner(item.runner.id) : undefined}
        accessibilityRole={onOpenRunner ? 'link' : undefined}
        testID={`feed-runner-${item.id}`}
      >
        {formatFeedHeadline(item)}
      </Text>

      {activity ? (
        <View style={styles.activityBody}>
          <Text style={styles.activityTitle}>
            {activity.title && activity.title.trim().length > 0
              ? activity.title.trim()
              : activityTypeLabel(activity.type)}
          </Text>

          <View style={styles.metricsRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.distance')}</Text>
              <Text style={styles.metricValue}>
                {activity.distanceM !== null ? formatDistanceKm(activity.distanceM) : '—'}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.movingTime')}</Text>
              <Text style={styles.metricValue}>
                {activity.movingTimeS !== null ? formatDuration(activity.movingTimeS) : '—'}
              </Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.avgPace')}</Text>
              <Text style={styles.metricValue}>{formatPaceMinPerKm(activity.avgPaceSPerKm)}</Text>
            </View>
          </View>

          <View style={styles.routePrivacyBox} testID={`feed-activity-route-slot-${item.id}`}>
            <Text style={styles.routePrivacyText}>{formatFeedRoutePrivacy(activity)}</Text>
          </View>

          <View style={styles.badgesRow}>
            {activity.newZones > 0 ? (
              <View style={styles.highlightBadge}>
                <Text style={styles.highlightBadgeText}>
                  {t('feed.newZonesBadge', { count: activity.newZones })}
                </Text>
              </View>
            ) : null}
            {activity.xpEarned > 0 ? (
              <View style={styles.secondaryBadge}>
                <Text style={styles.secondaryBadgeText}>
                  {t('feed.xpBadge', { xp: activity.xpEarned })}
                </Text>
              </View>
            ) : null}
          </View>

          {activity.kudosCount + activity.commentCount > 0 ? (
            <Text style={styles.metaText} testID={`feed-social-${item.id}`}>
              {t('feed.socialCounts', {
                kudos: activity.kudosCount,
                comments: activity.commentCount,
              })}
            </Text>
          ) : null}

          {canOpenActivity && activity ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenActivity?.(activity.id)}
              style={styles.detailButton}
              testID={`feed-open-activity-${activity.id}`}
            >
              <Text style={styles.detailButtonText}>{t('feed.openActivityAction')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {item.zone ? (
        <View style={styles.metaRow}>
          <Text style={styles.metaText}>{t('feed.zoneLabel', { h3: item.zone.h3 })}</Text>
        </View>
      ) : null}

      {item.achievement ? (
        <View style={styles.badgesRow}>
          <View style={styles.highlightBadge}>
            <Text style={styles.highlightBadgeText}>{item.achievement.name}</Text>
          </View>
          {item.achievement.xp > 0 ? (
            <View style={styles.secondaryBadge}>
              <Text style={styles.secondaryBadgeText}>
                {t('feed.xpBadge', { xp: item.achievement.xp })}
              </Text>
            </View>
          ) : null}
        </View>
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
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    kindBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    kindBadgeText: {
      ...typography.scale.caption,
      color: colors.brand.primary,
    },
    timestampText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    headlineText: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    activityBody: {
      gap: spacing.sm,
    },
    activityTitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    metricsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    metricCell: {
      flex: 1,
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.background.primary,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      gap: 2,
    },
    metricLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    metricValue: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    routePrivacyBox: {
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.background.primary,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    routePrivacyText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    badgesRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    highlightBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    highlightBadgeText: {
      ...typography.scale.caption,
      color: colors.brand.onPrimary,
      ...typography.tabularNumbers,
    },
    secondaryBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    secondaryBadgeText: {
      ...typography.scale.caption,
      color: colors.text.primary,
      ...typography.tabularNumbers,
    },
    detailButton: {
      minHeight: layout.minTouchTargetSize,
      justifyContent: 'center',
      alignSelf: 'flex-start',
      paddingHorizontal: spacing.xs,
    },
    detailButtonText: {
      ...typography.scale.label,
      color: colors.brand.primary,
    },
    metaRow: {
      paddingTop: spacing.xs,
    },
    metaText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
