import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isValidActivityId, type FeedItem } from '@/api';
import { Card, Chip, HexBadge, Notice, StatGrid, StatTile } from '@/components';
import { t } from '@/i18n';
import { RoutePreview } from '@/map/route';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatClock, formatDistanceKm, formatPaceMinPerKm, formatRecentDateTime } from '@/utils';

import {
  feedKindIcon,
  formatFeedHeadline,
  formatFeedKindBadge,
  formatFeedRoutePrivacy,
} from './labels';

const AVATAR_SIZE = 42;

export type FeedItemCardProps = {
  item: FeedItem;
  onOpenActivity?: (activityId: string) => void;
};

/** One publication of P-14: who did what, and the route and numbers when it is a run. */
export function FeedItemCard({ item, onOpenActivity }: FeedItemCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { activity } = item;
  const headline = formatFeedHeadline(item);
  const detail = [formatRecentDateTime(item.occurredAt), activity?.title?.trim()]
    .filter(Boolean)
    .join(' · ');
  const noValue = t('activities.noValue');
  const metrics = activity
    ? [
        {
          key: 'distance',
          label: t('myProfile.metrics.distance'),
          value: activity.distanceM === null ? noValue : formatDistanceKm(activity.distanceM),
        },
        {
          key: 'time',
          label: t('activities.summary.time'),
          value: activity.movingTimeS === null ? noValue : formatClock(activity.movingTimeS),
        },
        {
          key: 'pace',
          label: t('activities.summary.pace'),
          value: formatPaceMinPerKm(activity.avgPaceSPerKm),
        },
      ]
    : [];
  const routeText = activity ? formatFeedRoutePrivacy(activity) : null;
  const hasRoute = (activity?.route.geometry?.coordinates.length ?? 0) > 1;
  const xp = activity?.xpEarned ?? item.achievement?.xp ?? 0;
  const newZones = activity?.newZones ?? 0;

  const content = (
    <>
      <View style={styles.header}>
        <HexBadge size={AVATAR_SIZE} color={colors.progress}>
          <Text style={styles.initial}>{item.runner.handle.charAt(0).toUpperCase()}</Text>
        </HexBadge>
        <View style={styles.names}>
          <Text style={styles.headline}>{headline}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
      </View>

      {activity ? (
        <>
          <View
            accessible
            accessibilityLabel={routeText ?? undefined}
            testID={`feed-activity-route-slot-${item.id}`}
          >
            {hasRoute ? (
              <RoutePreview route={activity.route} />
            ) : (
              <Notice
                icon={activity.route.properties.isTrimmed ? 'shield-lock' : 'route'}
                variant="inset"
                message={routeText ?? ''}
              />
            )}
          </View>
          <StatGrid>
            {metrics.map((metric) => (
              <StatTile
                key={metric.key}
                compact
                variant="inset"
                label={metric.label}
                value={metric.value}
              />
            ))}
          </StatGrid>
        </>
      ) : null}

      {!activity || newZones > 0 || xp > 0 ? (
        <View style={styles.chips}>
          {activity ? null : (
            <Chip icon={feedKindIcon(item.kind)} label={formatFeedKindBadge(item.kind)} />
          )}
          {newZones > 0 ? (
            <Chip
              icon="flag"
              label={
                newZones === 1
                  ? t('feed.newZoneBadge')
                  : t('feed.newZonesBadge', { count: newZones })
              }
            />
          ) : null}
          {xp > 0 ? <Chip label={t('feed.xpBadge', { xp })} /> : null}
        </View>
      ) : null}
    </>
  );

  if (!activity || !onOpenActivity || !isValidActivityId(activity.id)) {
    return (
      <Card style={styles.card} testID={`feed-item-${item.id}`}>
        {content}
      </Card>
    );
  }

  return (
    <View testID={`feed-item-${item.id}`}>
      <Card
        style={styles.card}
        onPress={() => onOpenActivity(activity.id)}
        accessibilityLabel={[
          headline,
          detail,
          ...metrics.map((metric) => `${metric.label}: ${metric.value}`),
          routeText,
          t('feed.openActivityAction'),
        ].join('. ')}
        testID={`feed-open-activity-${activity.id}`}
      >
        {content}
      </Card>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.md + 2, gap: spacing.md - 1 },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 1 },
    initial: { ...typography.scale.titleSm, color: colors.text.primary },
    names: { flex: 1 },
    headline: { ...typography.scale.titleSm, color: colors.text.primary },
    detail: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
}
