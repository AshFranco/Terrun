import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ACTIVITY_SUMMARY_POLL_LIMIT_MS,
  activityQueryKey,
  ApiError,
  hasActivityPollingExpired,
  isValidActivityId,
  useActivityQuery,
  useActivityRouteQuery,
  useActivitySplitsQuery,
  useMyXpQuery,
  type ActivityResponse,
} from '@/api';
import {
  activityDisplayTitle,
  activityStatusLabel,
  activityStatusReasonMessage,
  activityTypeLabel,
  SplitsTable,
  TerritoryZoneList,
} from '@/activities';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { XpProgressBar } from '@/profile';
import {
  radius,
  spacing,
  typography,
  uppercaseTracking,
  useTheme,
  type ColorPalette,
} from '@/theme';
import {
  formatActivityDateTime,
  formatCaloriesKcal,
  formatDistanceKm,
  formatDuration,
  formatElevationM,
  formatPaceMinPerKm,
} from '@/utils';

const SUMMARY_XP_LIMIT = 5;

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

function SummaryStatusBanner({
  activity,
}: {
  activity: ActivityResponse;
}): React.JSX.Element | null {
  switch (activity.status) {
    case 'in_review':
      return (
        <AuthBanner
          message={`${activityStatusLabel(activity.status)}. ${activityStatusReasonMessage(activity.statusReason)}`}
          tone="info"
          testID="activity-summary-status-notice"
        />
      );
    case 'rejected':
    case 'failed':
      return (
        <AuthBanner
          message={`${activityStatusLabel(activity.status)}. ${activityStatusReasonMessage(activity.statusReason)}`}
          tone="error"
          testID="activity-summary-status-notice"
        />
      );
    default:
      return null;
  }
}

/**
 * P-09 (`CTZ-34`, `RF-18`, `LLD §5.1` & `§5.2`): post-run summary screen.
 * Polls `GET /api/v1/activities/{id}` until the activity leaves `pending`/`processing`, displays
 * official metrics, `XpProgressBar` (`CTZ-57`), splits, and the zones of the run with the
 * cells it visited in each one (`CTZ-44`).
 */
export default function ActivitySummaryScreen(): React.JSX.Element {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams<{ id?: string }>();
  const activityId = typeof params.id === 'string' ? params.id : undefined;
  const hasValidId = isValidActivityId(activityId);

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
  const splitsQuery = useActivitySplitsQuery(activityId, isProcessed);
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

  const backToMapButton = (
    <Button
      label={t('activities.summary.backToMapAction')}
      variant="ghost"
      onPress={() => router.replace('/(tabs)/map')}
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
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-summary-not-found">
          <AuthBanner message={t('activities.summary.notFound')} tone="error" />
          {backToMapButton}
        </Card>
      </SafeAreaView>
    );
  }

  if (activityQuery.isPending) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator
          size="large"
          color={colors.brand.primary}
          testID="activity-summary-loading"
        />
        <Text style={styles.secondaryText}>{t('activities.summary.loading')}</Text>
      </SafeAreaView>
    );
  }

  if (activityQuery.isError || !activity) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-summary-load-error">
          <AuthBanner message={t('activities.summary.loadError')} tone="error" />
          <Button
            label={t('activities.summary.retry')}
            onPress={() => void activityQuery.refetch()}
            fullWidth
            testID="activity-summary-retry-button"
          />
          {backToMapButton}
        </Card>
      </SafeAreaView>
    );
  }

  const title = activityDisplayTitle(activity);

  if (isWaitingForProcessing) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.headerBlock}>
            <Text style={styles.eyebrow}>{t('activities.summary.eyebrow')}</Text>
            <Text style={styles.screenHeading} accessibilityRole="header">
              {summaryHeading(activity.status)}
            </Text>
            <Text style={styles.activityTitle}>{title}</Text>
            <Text style={styles.caption}>
              {activityTypeLabel(activity.type)} · {formatActivityDateTime(activity.startedAt)}
            </Text>
          </View>

          <Card style={styles.processingCard} testID="activity-summary-processing">
            {isPollingStopped ? null : (
              <ActivityIndicator size="large" color={colors.brand.primary} />
            )}
            <Text style={styles.sectionTitle}>
              {isPollingStopped
                ? t('activities.summary.pollingStoppedTitle')
                : t('activities.summary.processingTitle')}
            </Text>
            <Text style={styles.secondaryText} testID="activity-summary-processing-body">
              {isPollingStopped
                ? t('activities.summary.pollingStoppedBody')
                : t('activities.summary.processingBody')}
            </Text>
          </Card>

          <View style={styles.actions}>{backToMapButton}</View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const noValue = t('activities.noValue');
  const visitedZones = activity.territory?.zones ?? [];
  const route = routeQuery.data;
  const routePoints = route?.geometry?.coordinates.length ?? 0;

  const metrics: ReadonlyArray<{ testID: string; label: string; value: string }> = [
    {
      testID: 'activity-summary-metric-distance',
      label: t('activities.detail.distance'),
      value: activity.distanceM === null ? noValue : formatDistanceKm(activity.distanceM),
    },
    {
      testID: 'activity-summary-metric-moving-time',
      label: t('activities.detail.movingTime'),
      value: activity.movingTimeS === null ? noValue : formatDuration(activity.movingTimeS),
    },
    {
      testID: 'activity-summary-metric-elapsed-time',
      label: t('activities.detail.elapsedTime'),
      value: activity.elapsedTimeS === null ? noValue : formatDuration(activity.elapsedTimeS),
    },
    {
      testID: 'activity-summary-metric-pace',
      label: t('activities.detail.avgPace'),
      value: formatPaceMinPerKm(activity.avgPaceSPerKm),
    },
    {
      testID: 'activity-summary-metric-elevation-gain',
      label: t('activities.detail.elevationGain'),
      value: activity.elevationGainM === null ? noValue : formatElevationM(activity.elevationGainM),
    },
    {
      testID: 'activity-summary-metric-calories',
      label: t('activities.detail.calories'),
      value: activity.calories === null ? noValue : formatCaloriesKcal(activity.calories),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerBlock} testID="activity-summary-header">
          <Text style={styles.eyebrow}>{t('activities.summary.eyebrow')}</Text>
          <Text
            style={styles.screenHeading}
            accessibilityRole="header"
            testID="activity-summary-heading"
          >
            {summaryHeading(activity.status)}
          </Text>
          <Text style={styles.activityTitle} testID="activity-summary-title">
            {title}
          </Text>
          <Text style={styles.caption}>
            {activityTypeLabel(activity.type)} · {formatActivityDateTime(activity.startedAt)}
          </Text>
        </View>

        <SummaryStatusBanner activity={activity} />

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>{t('activities.detail.metricsTitle')}</Text>
          <View style={styles.metricGrid}>
            {metrics.map((metric) => (
              <View key={metric.testID} style={styles.metricTile}>
                <Text style={styles.metricLabel}>{metric.label}</Text>
                <Text style={styles.metricValue} testID={metric.testID}>
                  {metric.value}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {isProcessed ? (
          <Card style={styles.card} testID="activity-summary-xp-card">
            <Text style={styles.sectionTitle}>{t('activities.summary.xpTitle')}</Text>
            {xpQuery.isPending ? (
              <ActivityIndicator
                size="small"
                color={colors.brand.primary}
                testID="activity-summary-xp-loading"
              />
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
              <Text style={styles.secondaryText} testID="activity-summary-xp-fallback">
                {activity.xpEarned > 0
                  ? t('activities.summary.xpEarnedFallback', { xp: activity.xpEarned })
                  : t('activities.summary.xpZeroFallback', { xp: activity.xpEarned })}
              </Text>
            )}
          </Card>
        ) : null}

        {isProcessed ? (
          <Card style={styles.card} testID="activity-summary-territory-card">
            <Text style={styles.sectionTitle}>{t('activities.summary.territoryTitle')}</Text>
            <View testID="activity-summary-new-zones-slot" style={styles.slotBlock}>
              <Text style={styles.zoneHighlight} testID="activity-summary-new-zones-count">
                {activity.newZones > 0
                  ? t('activities.summary.newZonesCount', { count: activity.newZones })
                  : t('activities.summary.noNewZones')}
              </Text>
              {visitedZones.length > 0 ? (
                <Text style={styles.caption} testID="activity-summary-visited-zones-count">
                  {t('activities.summary.visitedZonesCount', { count: visitedZones.length })}
                </Text>
              ) : null}
            </View>
            {visitedZones.length > 0 ? <TerritoryZoneList zones={visitedZones} /> : null}
          </Card>
        ) : null}

        {isProcessed ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>{t('activities.detail.routeTitle')}</Text>
            {/* Jorge plugs the MapLibre route preview here (P-09 / P-11) */}
            <View testID="activity-summary-route-slot" style={styles.slotBlock}>
              {routeQuery.isPending ? (
                <Text style={styles.secondaryText}>{t('activities.detail.routeUnavailable')}</Text>
              ) : routeQuery.isError ? (
                <AuthBanner message={t('activities.detail.routeLoadError')} tone="error" />
              ) : route?.geometry ? (
                <Text style={styles.secondaryText} testID="activity-summary-route-summary">
                  {t('activities.detail.routeSummary', { points: routePoints })}
                </Text>
              ) : (
                <Text style={styles.secondaryText}>{t('activities.detail.routeUnavailable')}</Text>
              )}
            </View>
          </Card>
        ) : null}

        {isProcessed ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>{t('activities.detail.splitsTitle')}</Text>
            {splitsQuery.isPending ? (
              <ActivityIndicator size="small" color={colors.brand.primary} />
            ) : splitsQuery.isError ? (
              <AuthBanner message={t('activities.detail.splitsLoadError')} tone="error" />
            ) : splitsQuery.data.length === 0 ? (
              <Text style={styles.secondaryText} testID="activity-summary-splits-empty">
                {t('activities.detail.splitsEmpty')}
              </Text>
            ) : (
              <SplitsTable splits={splitsQuery.data} />
            )}
          </Card>
        ) : null}

        <View style={styles.actions}>
          <Button
            label={t('activities.summary.openDetailAction')}
            onPress={() => router.replace(`/activity/${activity.id}` as Href)}
            fullWidth
            testID="activity-summary-detail-button"
          />
          {backToMapButton}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    centeredScreen: {
      flex: 1,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.md,
    },
    messageCard: {
      width: '100%',
      padding: spacing.lg,
      gap: spacing.md,
    },
    scrollContent: {
      padding: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    headerBlock: {
      gap: spacing.xs,
    },
    eyebrow: {
      ...typography.scale.caption,
      ...typography.font.bold,
      color: colors.brand.primary,
      letterSpacing: uppercaseTracking(typography.scale.caption.fontSize),
    },
    screenHeading: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    activityTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    processingCard: {
      padding: spacing.xl,
      alignItems: 'center',
      gap: spacing.md,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    caption: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    zoneHighlight: {
      ...typography.scale.label,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    metricGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    metricTile: {
      width: '48%',
      flexGrow: 1,
      padding: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
      gap: spacing.xs,
    },
    metricLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    metricValue: {
      ...typography.scale.titleMd,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    slotBlock: {
      gap: spacing.xs,
    },
    actions: {
      gap: spacing.xs,
    },
  });
}
