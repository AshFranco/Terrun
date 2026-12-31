import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
  SplitsTable,
} from '@/activities';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { ActivitySocialCard } from '@/social';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import {
  formatActivityDateTime,
  formatCaloriesKcal,
  formatDistanceKm,
  formatDuration,
  formatElevationM,
  formatPaceMinPerKm,
} from '@/utils';

const METERS_PER_SECOND_TO_KMH = 3.6;

function formatMaxSpeed(maxSpeedMps: number): string {
  return `${(maxSpeedMps * METERS_PER_SECOND_TO_KMH).toFixed(1)} km/h`;
}

function StatusNotice({ activity }: { activity: ActivityResponse }): React.JSX.Element | null {
  switch (activity.status) {
    case 'pending':
    case 'processing':
      return (
        <AuthBanner
          message={t('activities.detail.processingNotice')}
          tone="info"
          testID="activity-status-notice"
        />
      );
    case 'in_review':
      return (
        <AuthBanner
          message={`${activityStatusLabel(activity.status)}. ${activityStatusReasonMessage(activity.statusReason)}`}
          tone="info"
          testID="activity-status-notice"
        />
      );
    case 'rejected':
    case 'failed':
      return (
        <AuthBanner
          message={`${activityStatusLabel(activity.status)}. ${activityStatusReasonMessage(activity.statusReason)}`}
          tone="error"
          testID="activity-status-notice"
        />
      );
    default:
      return null;
  }
}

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

  const activityQuery = useActivityQuery(activityId);
  const activity = activityQuery.data;
  const isProcessed = activity?.status === 'processed';
  const splitsQuery = useActivitySplitsQuery(activityId, isProcessed);
  const routeQuery = useActivityRouteQuery(activityId, isProcessed);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    if (openedFromFeed) {
      router.replace('/(tabs)/feed');
      return;
    }

    if (openedFromNotifications) {
      router.replace('/notifications' as Href);
      return;
    }

    router.replace('/profile/activities');
  };

  const backLabel =
    openedFromHistory || (!openedFromFeed && !openedFromNotifications && !canGoBack)
      ? t('activities.detail.backToHistory')
      : t('activities.detail.back');

  const backButton = (
    <Button
      label={backLabel}
      variant="ghost"
      tone="neutral"
      onPress={handleBack}
      fullWidth
      testID="activity-back-button"
    />
  );

  const isNotFound =
    !hasValidId ||
    (activityQuery.error instanceof ApiError &&
      (activityQuery.error.status === 404 || activityQuery.error.status === 403));

  if (isNotFound) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-not-found">
          <AuthBanner message={t('activities.detail.notFound')} tone="error" />
          {backButton}
        </Card>
      </SafeAreaView>
    );
  }

  if (activityQuery.isPending) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator size="large" color={colors.brand.primary} testID="activity-loading" />
        <Text style={styles.secondaryText}>{t('activities.detail.loading')}</Text>
      </SafeAreaView>
    );
  }

  if (activityQuery.isError || !activity) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-load-error">
          <AuthBanner message={t('activities.detail.loadError')} tone="error" />
          <Button
            label={t('activities.detail.retry')}
            onPress={() => void activityQuery.refetch()}
            fullWidth
            testID="activity-retry-button"
          />
          {backButton}
        </Card>
      </SafeAreaView>
    );
  }

  const noValue = t('activities.noValue');
  const title = activityDisplayTitle(activity);
  const route = routeQuery.data;
  const routePoints = route?.geometry?.coordinates.length ?? 0;

  const metrics: ReadonlyArray<{ testID: string; label: string; value: string }> = [
    {
      testID: 'activity-metric-distance',
      label: t('activities.detail.distance'),
      value: activity.distanceM === null ? noValue : formatDistanceKm(activity.distanceM),
    },
    {
      testID: 'activity-metric-moving-time',
      label: t('activities.detail.movingTime'),
      value: activity.movingTimeS === null ? noValue : formatDuration(activity.movingTimeS),
    },
    {
      testID: 'activity-metric-elapsed-time',
      label: t('activities.detail.elapsedTime'),
      value: activity.elapsedTimeS === null ? noValue : formatDuration(activity.elapsedTimeS),
    },
    {
      testID: 'activity-metric-pace',
      label: t('activities.detail.avgPace'),
      value: formatPaceMinPerKm(activity.avgPaceSPerKm),
    },
    {
      testID: 'activity-metric-max-speed',
      label: t('activities.detail.maxSpeed'),
      value: activity.maxSpeedMps === null ? noValue : formatMaxSpeed(activity.maxSpeedMps),
    },
    {
      testID: 'activity-metric-elevation-gain',
      label: t('activities.detail.elevationGain'),
      value: activity.elevationGainM === null ? noValue : formatElevationM(activity.elevationGainM),
    },
    {
      testID: 'activity-metric-elevation-loss',
      label: t('activities.detail.elevationLoss'),
      value: activity.elevationLossM === null ? noValue : formatElevationM(activity.elevationLossM),
    },
    {
      testID: 'activity-metric-calories',
      label: t('activities.detail.calories'),
      value: activity.calories === null ? noValue : formatCaloriesKcal(activity.calories),
    },
    {
      testID: 'activity-metric-new-zones',
      label: t('activities.detail.newZones'),
      value: String(activity.newZones),
    },
    {
      testID: 'activity-metric-xp',
      label: t('activities.detail.xpEarned'),
      value: String(activity.xpEarned),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.screenHeading}>{t('activities.detail.title')}</Text>

        <Card style={styles.card}>
          <Text style={styles.title} testID="activity-title">
            {title}
          </Text>
          <Text style={styles.caption}>
            {activityTypeLabel(activity.type)} · {formatActivityDateTime(activity.startedAt)}
          </Text>
          <Text style={styles.caption}>
            {t('activities.detail.visibilityLine', {
              visibility: activityVisibilityLabel(activity.visibility),
            })}
          </Text>
          <StatusNotice activity={activity} />
        </Card>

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

        {activity.description ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>{t('activities.detail.descriptionTitle')}</Text>
            <Text style={styles.secondaryText} testID="activity-description">
              {activity.description}
            </Text>
          </Card>
        ) : null}

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>{t('activities.detail.routeTitle')}</Text>
          {/* Jorge plugs the MapLibre map of the route here (CTZ-35, P-11) */}
          <View testID="activity-route-map-slot" style={styles.routeSlot}>
            {!isProcessed || routeQuery.isPending ? (
              <Text style={styles.secondaryText}>{t('activities.detail.routeUnavailable')}</Text>
            ) : routeQuery.isError ? (
              <AuthBanner message={t('activities.detail.routeLoadError')} tone="error" />
            ) : route?.geometry ? (
              <>
                <Text style={styles.secondaryText} testID="activity-route-summary">
                  {t('activities.detail.routeSummary', { points: routePoints })}
                </Text>
                {route.properties.isTrimmed ? (
                  <Text style={styles.caption}>{t('activities.detail.routeTrimmed')}</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.secondaryText}>{t('activities.detail.routeUnavailable')}</Text>
            )}
          </View>
        </Card>

        {isProcessed ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>{t('activities.detail.splitsTitle')}</Text>
            {splitsQuery.isPending ? (
              <ActivityIndicator size="small" color={colors.brand.primary} />
            ) : splitsQuery.isError ? (
              <AuthBanner message={t('activities.detail.splitsLoadError')} tone="error" />
            ) : splitsQuery.data.length === 0 ? (
              <Text style={styles.secondaryText} testID="activity-splits-empty">
                {t('activities.detail.splitsEmpty')}
              </Text>
            ) : (
              <SplitsTable splits={splitsQuery.data} />
            )}
          </Card>
        ) : null}

        {isProcessed ? <ActivitySocialCard activity={activity} /> : null}

        <View style={styles.actions}>
          {activity.isOwner ? (
            <Button
              label={t('activities.detail.editAction')}
              onPress={() => router.push(`/activity/${activity.id}/edit`)}
              fullWidth
              testID="activity-edit-button"
            />
          ) : (
            <>
              <Button
                label={t('social.seeRunner', { handle: activity.owner.handle })}
                variant="secondary"
                onPress={() => router.push(`/user/${activity.owner.id}` as Href)}
                fullWidth
                testID="activity-owner-button"
              />
              <Button
                label={t('social.report')}
                variant="ghost"
                tone="neutral"
                onPress={() => router.push(`/report?type=activity&id=${activity.id}` as Href)}
                fullWidth
                testID="activity-report-button"
              />
            </>
          )}
          {backButton}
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
      gap: spacing.md,
    },
    screenHeading: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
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
    routeSlot: {
      gap: spacing.xs,
    },
    actions: {
      gap: spacing.xs,
    },
  });
}
