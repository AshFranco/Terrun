import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  ApiError,
  isValidActivityId,
  useActivityQuery,
  useActivityRouteQuery,
  useActivitySplitsQuery,
  type ActivityResponse,
} from '@/api';
import {
  activityDisplayTitle,
  activityStatusLabel,
  activityStatusReasonMessage,
  activityTypeLabel,
  activityVisibilityLabel,
  ActivityZonesSheet,
  routeEmptyText,
  RouteScreen,
  SplitsTable,
} from '@/activities';
import {
  Button,
  Chip,
  EmptyState,
  ListGroup,
  ListRow,
  Notice,
  PageScreen,
  SectionTitle,
  Skeleton,
  StatGrid,
  StatTile,
} from '@/components';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import {
  formatActivityDateTime,
  formatCaloriesKcal,
  formatClock,
  formatDistanceKm,
  formatElevationM,
  formatPaceMinPerKm,
  formatSpeedKmh,
} from '@/utils';

function StatusNotice({ activity }: { activity: ActivityResponse }): React.JSX.Element | null {
  if (activity.status === 'processed') {
    return null;
  }
  const isWaiting = activity.status === 'pending' || activity.status === 'processing';
  return (
    <Notice
      icon={isWaiting ? 'clock' : 'alert-circle'}
      tone={activity.status === 'rejected' || activity.status === 'failed' ? 'error' : 'neutral'}
      variant="inset"
      message={
        isWaiting
          ? t('activities.detail.processingNotice')
          : `${activityStatusLabel(activity.status)}. ${activityStatusReasonMessage(activity.statusReason)}`
      }
      testID="activity-status-notice"
    />
  );
}

/** P-11. */
export default function ActivityDetailScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams<{ id?: string; from?: string }>();
  const activityId = typeof params.id === 'string' ? params.id : undefined;
  const hasValidId = isValidActivityId(activityId);
  const openedFromFeed = params.from === 'feed';
  const openedFromHistory = params.from === 'history';
  const openedFromNotifications = params.from === 'notifications';
  const canGoBack = router.canGoBack();
  const [areZonesOpen, setAreZonesOpen] = useState(false);

  const activityQuery = useActivityQuery(activityId);
  const activity = activityQuery.data;
  const isProcessed = activity?.status === 'processed';
  const splitsQuery = useActivitySplitsQuery(activityId, isProcessed);
  const routeQuery = useActivityRouteQuery(activityId, isProcessed);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else if (openedFromFeed) {
      router.replace('/(tabs)/feed');
    } else if (openedFromNotifications) {
      router.replace('/notifications' as Href);
    } else {
      router.replace('/profile/activities');
    }
  };
  const back = {
    onBack: handleBack,
    backLabel:
      openedFromHistory || (!openedFromFeed && !openedFromNotifications && !canGoBack)
        ? t('activities.detail.backToHistory')
        : t('activities.detail.back'),
    backTestID: 'activity-back-button',
  };

  const isNotFound =
    !hasValidId ||
    (activityQuery.error instanceof ApiError &&
      (activityQuery.error.status === 404 || activityQuery.error.status === 403));

  if (isNotFound) {
    return (
      <PageScreen {...back}>
        <EmptyState
          icon="search"
          title={t('activities.detail.notFound')}
          testID="activity-not-found"
        />
      </PageScreen>
    );
  }

  if (activityQuery.isPending) {
    return (
      <PageScreen {...back}>
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('activities.detail.loading')}
          testID="activity-loading"
        >
          <Skeleton height={180} borderRadius={radius.tile} />
          <Skeleton width="70%" height={30} />
          <Skeleton width="40%" height={46} />
          <Skeleton height={130} borderRadius={radius.tile} />
        </View>
      </PageScreen>
    );
  }

  if (activityQuery.isError || !activity) {
    return (
      <PageScreen {...back}>
        <EmptyState
          icon="alert-circle"
          title={t('activities.detail.loadError')}
          testID="activity-load-error"
        >
          <Button
            label={t('activities.detail.retry')}
            onPress={() => void activityQuery.refetch()}
            fullWidth
            testID="activity-retry-button"
          />
        </EmptyState>
      </PageScreen>
    );
  }

  const noValue = t('activities.noValue');
  const route = routeQuery.data;
  const zones = activity.territory?.zones ?? [];
  const [distance, unit] =
    activity.distanceM === null ? [noValue] : formatDistanceKm(activity.distanceM).split(' ');

  const metrics: readonly { testID: string; label: string; value: string }[] = [
    {
      testID: 'activity-metric-moving-time',
      label: t('activities.detail.movingTime'),
      value: activity.movingTimeS === null ? noValue : formatClock(activity.movingTimeS),
    },
    {
      testID: 'activity-metric-pace',
      label: t('activities.detail.avgPace'),
      value: formatPaceMinPerKm(activity.avgPaceSPerKm),
    },
    {
      testID: 'activity-metric-elapsed-time',
      label: t('activities.detail.elapsedTime'),
      value: activity.elapsedTimeS === null ? noValue : formatClock(activity.elapsedTimeS),
    },
    {
      testID: 'activity-metric-max-speed',
      label: t('activities.detail.maxSpeed'),
      value: activity.maxSpeedMps === null ? noValue : formatSpeedKmh(activity.maxSpeedMps),
    },
    {
      testID: 'activity-metric-elevation-gain',
      label: t('activities.detail.elevationGain'),
      value: activity.elevationGainM === null ? noValue : formatElevationM(activity.elevationGainM),
    },
    {
      testID: 'activity-metric-calories',
      label: t('activities.detail.calories'),
      value: activity.calories === null ? noValue : formatCaloriesKcal(activity.calories),
    },
  ];

  return (
    <RouteScreen
      key={activity.id}
      route={route}
      zones={zones}
      emptyText={routeEmptyText(routeQuery, isProcessed)}
      onRetryRoute={routeQuery.isError ? () => void routeQuery.refetch() : undefined}
      leftButton={{
        icon: 'arrow-left',
        label: back.backLabel,
        onPress: handleBack,
        testID: back.backTestID,
      }}
      rightButton={
        activity.isOwner
          ? {
              icon: 'pencil',
              label: t('activities.detail.editAction'),
              onPress: () => router.push(`/activity/${activity.id}/edit`),
              testID: 'activity-edit-button',
            }
          : undefined
      }
    >
      <Text style={styles.title} accessibilityRole="header" testID="activity-title">
        {activityDisplayTitle(activity)}
      </Text>
      <Text style={styles.secondary}>
        {[
          formatActivityDateTime(activity.startedAt),
          activityTypeLabel(activity.type),
          activityVisibilityLabel(activity.visibility),
        ].join(' · ')}
      </Text>

      <View style={styles.distanceRow}>
        <Text style={styles.distance} testID="activity-metric-distance">
          {distance}
          {unit ? <Text style={styles.unit}> {unit}</Text> : null}
        </Text>
        <View style={styles.chips}>
          {activity.newZones > 0 ? (
            <Chip
              icon="flag"
              label={
                activity.newZones === 1
                  ? t('activities.detail.zoneChip')
                  : t('activities.detail.zonesChip', { count: activity.newZones })
              }
              testID="activity-metric-new-zones"
            />
          ) : null}
          {activity.xpEarned > 0 ? (
            <Chip
              label={t('feed.xpBadge', { xp: activity.xpEarned })}
              testID="activity-metric-xp"
            />
          ) : null}
        </View>
      </View>

      <View style={styles.sections}>
        <StatusNotice activity={activity} />
        <StatGrid>
          {metrics.map((metric) => (
            <StatTile
              key={metric.testID}
              compact
              variant="inset"
              label={metric.label}
              value={metric.value}
              testID={metric.testID}
            />
          ))}
        </StatGrid>

        {route?.geometry && route.properties.isTrimmed ? (
          <Notice
            icon="shield-lock"
            variant="inset"
            message={t('activities.detail.routeTrimmed')}
          />
        ) : null}

        {activity.description ? (
          <View style={styles.section}>
            <SectionTitle>{t('activities.detail.descriptionTitle')}</SectionTitle>
            <Text style={styles.body} testID="activity-description">
              {activity.description}
            </Text>
          </View>
        ) : null}

        {zones.length > 0 ? (
          <ListGroup variant="inset">
            <ListRow
              icon="hexagon"
              label={t('activities.summary.territoryTitle')}
              value={String(zones.length)}
              onPress={() => setAreZonesOpen(true)}
              testID="activity-zones-button"
            />
          </ListGroup>
        ) : null}

        {isProcessed ? (
          <View style={styles.section}>
            <SectionTitle>{t('activities.detail.splitsTitle')}</SectionTitle>
            {splitsQuery.isPending ? (
              <Skeleton height={120} borderRadius={radius.md} />
            ) : splitsQuery.isError ? (
              <Notice
                icon="alert-circle"
                tone="error"
                variant="inset"
                message={t('activities.detail.splitsLoadError')}
                action={{
                  label: t('activities.detail.retry'),
                  onPress: () => void splitsQuery.refetch(),
                  testID: 'activity-splits-retry',
                }}
              />
            ) : splitsQuery.data.length === 0 ? (
              <Text style={styles.secondary} testID="activity-splits-empty">
                {t('activities.detail.splitsEmpty')}
              </Text>
            ) : (
              <SplitsTable splits={splitsQuery.data} />
            )}
          </View>
        ) : null}
      </View>

      <ActivityZonesSheet
        isOpen={areZonesOpen}
        zones={zones}
        onOpenZone={(h3) => {
          setAreZonesOpen(false);
          router.push(`/zone/${h3}` as Href);
        }}
        onClose={() => setAreZonesOpen(false)}
      />
    </RouteScreen>
  );
}

const DISTANCE_SIZE = { fontSize: 42, lineHeight: 46 } as const;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    loading: { gap: spacing.lg },
    title: { ...typography.scale.titleXl, color: colors.text.primary },
    secondary: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    body: { ...typography.scale.body, color: colors.text.primary },
    distanceRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: spacing.sm,
      marginVertical: spacing.sm + 2,
    },
    distance: {
      ...typography.font.extrabold,
      ...typography.tabularNumbers,
      ...DISTANCE_SIZE,
      color: colors.text.primary,
    },
    unit: { ...typography.font.medium, fontSize: 18 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    sections: { gap: spacing.lg },
    section: { gap: spacing.sm },
  });
}
