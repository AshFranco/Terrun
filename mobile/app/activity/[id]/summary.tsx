import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ACTIVITY_SUMMARY_POLL_LIMIT_MS,
  activityQueryKey,
  ApiError,
  hasActivityPollingExpired,
  isValidActivityId,
  useActivityQuery,
  useActivityRouteQuery,
  useMyXpQuery,
  type ActivityResponse,
} from '@/api';
import {
  activityDisplayTitle,
  activityStatusReasonMessage,
  activityTypeLabel,
  ActivityZonesSheet,
  routeEmptyText,
  RouteScreen,
  sortActivityZones,
} from '@/activities';
import {
  Button,
  EmptyState,
  HexBadge,
  Icon,
  PageScreen,
  SevenCells,
  Skeleton,
  StatGrid,
  StatTile,
} from '@/components';
import { t } from '@/i18n';
import { XpProgressBar } from '@/profile';
import { opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import {
  formatClock,
  formatDistanceKm,
  formatElevationM,
  formatPaceMinPerKm,
  formatRecentDateTime,
} from '@/utils';

const SUMMARY_XP_LIMIT = 5;
const SKELETON_TILES = [0, 1, 2];

/** P-09 heading by status: it only says "completed" when the server processed the activity. */
function summaryHeading(status: ActivityResponse['status']): string {
  switch (status) {
    case 'processed':
      return t('activities.summary.title');
    case 'in_review':
      return t('activities.summary.titleInReview');
    case 'rejected':
      return t('activities.summary.titleRejected');
    case 'failed':
      return t('activities.summary.titleFailed');
    default:
      return t('activities.summary.titleQueued');
  }
}

/**
 * P-09 (`CTZ-34`, `RF-18`, `LLD §5.1` & `§5.2`): post-run summary screen.
 * Polls `GET /api/v1/activities/{id}` until the activity leaves `pending`/`processing`. Then it shows
 * the route and the distance first, and what the run gave after: XP (`CTZ-57`) and zones. The rest of
 * the numbers and the splits are in P-11.
 */
export default function ActivitySummaryScreen(): React.JSX.Element {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams<{ id?: string }>();
  const activityId = typeof params.id === 'string' ? params.id : undefined;
  const hasValidId = isValidActivityId(activityId);
  const [areZonesOpen, setAreZonesOpen] = useState(false);

  const activityQuery = useActivityQuery(activityId, {
    pollLimitMs: ACTIVITY_SUMMARY_POLL_LIMIT_MS,
  });
  const activity = activityQuery.data;
  const isWaitingForProcessing =
    activity?.status === 'pending' || activity?.status === 'processing';
  // `dataUpdatedAt` is read so the screen re-renders after every poll, even when the data is identical
  const pollingState =
    hasValidId && activityQuery.dataUpdatedAt > 0
      ? queryClient.getQueryState(activityQueryKey(activityId))
      : undefined;
  const isPollingStopped =
    isWaitingForProcessing &&
    hasActivityPollingExpired(pollingState?.dataUpdateCount ?? 0, ACTIVITY_SUMMARY_POLL_LIMIT_MS);
  const isOwner = activity?.isOwner ?? false;
  const isProcessed = activity?.status === 'processed' && isOwner;

  const xpQuery = useMyXpQuery(SUMMARY_XP_LIMIT, { enabled: hasValidId && isProcessed });
  const routeQuery = useActivityRouteQuery(activityId, isProcessed);

  const sawPendingRef = useRef(false);

  useEffect(() => {
    if (!activity || !activity.isOwner) {
      return;
    }

    if (activity.status === 'pending' || activity.status === 'processing') {
      sawPendingRef.current = true;
      return;
    }

    if (sawPendingRef.current) {
      sawPendingRef.current = false;
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    }
  }, [activity, queryClient]);

  const backToMap = () => router.replace('/(tabs)/map');
  const mapButton = (variant: 'primary' | 'secondary' | 'ghost') => (
    <Button
      label={t('activities.summary.backToMapAction')}
      variant={variant}
      tone="neutral"
      onPress={backToMap}
      fullWidth
      testID="activity-summary-map-button"
    />
  );

  const isNotFoundOrNotOwner =
    !hasValidId ||
    (activity !== undefined && !activity.isOwner) ||
    (activityQuery.error instanceof ApiError &&
      (activityQuery.error.status === 404 || activityQuery.error.status === 403));

  if (isNotFoundOrNotOwner) {
    return (
      <PageScreen>
        <EmptyState
          icon="search"
          title={t('activities.summary.notFound')}
          testID="activity-summary-not-found"
        >
          {mapButton('primary')}
        </EmptyState>
      </PageScreen>
    );
  }

  const placeholder = (
    <View style={styles.sections}>
      <Skeleton width="40%" height={42} />
      <View style={styles.skeletonRow}>
        {SKELETON_TILES.map((tile) => (
          <View key={tile} style={styles.skeletonTile}>
            <Skeleton height={58} borderRadius={radius.md} />
          </View>
        ))}
      </View>
      <Skeleton height={88} borderRadius={radius.tile} />
    </View>
  );

  if (activityQuery.isPending) {
    return (
      <PageScreen>
        <View
          accessible
          accessibilityLabel={t('activities.summary.loading')}
          testID="activity-summary-loading"
        >
          {placeholder}
        </View>
      </PageScreen>
    );
  }

  if (activityQuery.isError || !activity) {
    return (
      <PageScreen>
        <EmptyState
          icon="alert-circle"
          title={t('activities.summary.loadError')}
          testID="activity-summary-load-error"
        >
          <Button
            label={t('activities.summary.retry')}
            onPress={() => void activityQuery.refetch()}
            fullWidth
            testID="activity-summary-retry-button"
          />
          {mapButton('ghost')}
        </EmptyState>
      </PageScreen>
    );
  }

  const closeButton = {
    icon: 'x',
    label: t('activities.summary.close'),
    onPress: backToMap,
    testID: 'activity-summary-close-button',
  } as const;
  const subtitle = [
    formatRecentDateTime(activity.startedAt),
    // Without a title of its own, the type is all there is to say.
    activity.title?.trim() ? activityDisplayTitle(activity) : activityTypeLabel(activity.type),
  ].join(' · ');
  const heading = (
    <View testID="activity-summary-header">
      <Text
        style={styles.heading}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        testID="activity-summary-heading"
      >
        {summaryHeading(activity.status)}
      </Text>
      <Text style={styles.secondary} testID="activity-summary-title">
        {subtitle}
      </Text>
    </View>
  );

  if (isWaitingForProcessing) {
    return (
      <RouteScreen
        route={undefined}
        emptyText={t('activities.detail.routeUnavailable')}
        rightButton={closeButton}
        footer={mapButton('secondary')}
      >
        {heading}
        <View style={styles.waiting} testID="activity-summary-processing">
          <Text style={styles.waitingTitle}>
            {isPollingStopped
              ? t('activities.summary.pollingStoppedTitle')
              : t('activities.summary.processingTitle')}
          </Text>
          <Text style={styles.secondary} testID="activity-summary-processing-body">
            {isPollingStopped
              ? t('activities.summary.pollingStoppedBody')
              : t('activities.summary.processingBody')}
          </Text>
        </View>
        {isPollingStopped ? null : placeholder}
      </RouteScreen>
    );
  }

  const detailButton = (
    <Button
      label={t('activities.summary.openDetailAction')}
      onPress={() => router.push(`/activity/${activity.id}` as Href)}
      fullWidth
      testID="activity-summary-detail-button"
    />
  );
  const footer = (
    <>
      {detailButton}
      {mapButton('ghost')}
    </>
  );

  // Only the owner gets here, so it is not `processed`: under review, rejected or with an error.
  if (!isProcessed) {
    return (
      <RouteScreen
        route={undefined}
        emptyText={t('activities.detail.routeUnavailable')}
        rightButton={closeButton}
        footer={footer}
      >
        <View style={styles.statusIcon}>
          <HexBadge size={STATUS_ICON} color={colors.border.strong}>
            <Icon name="alert-circle" />
          </HexBadge>
        </View>
        {heading}
        <Text style={[styles.secondary, styles.reason]} testID="activity-summary-status-notice">
          {activityStatusReasonMessage(activity.statusReason)}
        </Text>
      </RouteScreen>
    );
  }

  const noValue = t('activities.noValue');
  const zones = sortActivityZones(activity.territory?.zones ?? []);
  const [distance, unit] =
    activity.distanceM === null ? [noValue] : formatDistanceKm(activity.distanceM).split(' ');

  return (
    <RouteScreen
      route={routeQuery.data}
      zones={activity.territory?.zones}
      emptyText={routeEmptyText(routeQuery, isProcessed)}
      onRetryRoute={routeQuery.isError ? () => void routeQuery.refetch() : undefined}
      rightButton={closeButton}
      footer={footer}
    >
      {heading}
      <Text style={styles.distance} testID="activity-summary-metric-distance">
        {distance}
        {unit ? <Text style={styles.unit}> {unit}</Text> : null}
      </Text>

      <View style={styles.sections}>
        <StatGrid>
          <StatTile
            compact
            variant="inset"
            label={t('activities.summary.time')}
            value={activity.movingTimeS === null ? noValue : formatClock(activity.movingTimeS)}
            testID="activity-summary-metric-moving-time"
          />
          <StatTile
            compact
            variant="inset"
            label={t('activities.summary.pace')}
            value={formatPaceMinPerKm(activity.avgPaceSPerKm)}
            testID="activity-summary-metric-pace"
          />
          <StatTile
            compact
            variant="inset"
            label={t('activities.detail.elevationGain')}
            value={
              activity.elevationGainM === null ? noValue : formatElevationM(activity.elevationGainM)
            }
            testID="activity-summary-metric-elevation-gain"
          />
        </StatGrid>

        <View style={styles.xpCard} testID="activity-summary-xp-card">
          {xpQuery.isPending ? (
            <View testID="activity-summary-xp-loading">
              <Skeleton height={48} />
            </View>
          ) : xpQuery.data ? (
            <XpProgressBar
              level={xpQuery.data.level}
              totalXp={xpQuery.data.totalXp}
              currentLevelXp={xpQuery.data.currentLevelXp}
              nextLevelXp={xpQuery.data.nextLevelXp}
              xpEarned={activity.xpEarned}
              testID="activity-summary-xp"
            />
          ) : (
            <Text style={styles.body} testID="activity-summary-xp-fallback">
              {activity.xpEarned > 0
                ? t('activities.summary.xpEarnedFallback', { xp: activity.xpEarned })
                : t('activities.summary.xpZeroFallback', { xp: activity.xpEarned })}
            </Text>
          )}
        </View>

        <Pressable
          onPress={() => setAreZonesOpen(true)}
          disabled={zones.length === 0}
          accessibilityRole={zones.length === 0 ? undefined : 'button'}
          style={({ pressed }) => [styles.zones, pressed && styles.pressed]}
          testID="activity-summary-territory-card"
        >
          <SevenCells filled={zones[0]?.cellsVisited ?? 0} size={ZONE_DRAWING} />
          <View style={styles.zonesText}>
            <Text style={styles.zonesTitle} testID="activity-summary-new-zones-count">
              {activity.newZones > 0
                ? t('activities.summary.newZonesCount', { count: activity.newZones })
                : t('activities.summary.noNewZones')}
            </Text>
            {zones.length > 0 ? (
              <Text style={styles.zonesDetail} testID="activity-summary-visited-zones-count">
                {t('activities.summary.visitedZonesCount', { count: zones.length })}
              </Text>
            ) : null}
          </View>
          {zones.length > 0 ? <Icon name="chevron-right" color={colors.text.secondary} /> : null}
        </Pressable>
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
const ZONE_DRAWING = 58;
const STATUS_ICON = 56;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    heading: { ...typography.scale.titleXl, color: colors.text.primary },
    secondary: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    body: { ...typography.scale.body, color: colors.text.primary },
    distance: {
      ...typography.font.extrabold,
      ...typography.tabularNumbers,
      ...DISTANCE_SIZE,
      color: colors.text.primary,
      marginVertical: spacing.sm + 2,
    },
    unit: { ...typography.font.medium, fontSize: 18 },
    sections: { gap: spacing.md + 2 },
    skeletonRow: { flexDirection: 'row', gap: spacing.sm },
    skeletonTile: { flex: 1 },
    waiting: { gap: spacing.xs, marginVertical: spacing.xl },
    waitingTitle: { ...typography.scale.titleMd, color: colors.text.primary },
    statusIcon: { marginBottom: spacing.md, alignItems: 'flex-start' },
    reason: { marginTop: spacing.md },
    xpCard: {
      padding: spacing.md + 2,
      borderRadius: radius.tile,
      backgroundColor: colors.background.primary,
    },
    zones: { flexDirection: 'row', alignItems: 'center', gap: spacing.md + 2 },
    zonesText: { flex: 1 },
    zonesTitle: { ...typography.scale.titleSm, color: colors.text.primary },
    zonesDetail: { ...typography.scale.bodySm, color: colors.text.secondary },
    pressed: { opacity: opacity.pressed },
  });
}
