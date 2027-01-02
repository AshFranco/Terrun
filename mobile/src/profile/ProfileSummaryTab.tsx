import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useMySummaryQuery, type MeResponse, type SummaryPeriod } from '@/api';
import {
  Button,
  ListGroup,
  ListRow,
  Notice,
  PillSelector,
  SectionTitle,
  SevenCells,
  Skeleton,
  StatGrid,
  StatTile,
} from '@/components';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import {
  formatCaloriesKcal,
  formatDistanceKm,
  formatDuration,
  formatElevationM,
  formatPaceMinPerKm,
  formatSignedCountDelta,
  formatSignedDistanceDeltaKm,
} from '@/utils';

const SUMMARY_PERIODS: readonly SummaryPeriod[] = ['week', 'month', 'year'];
const SKELETON_TILES = [0, 1, 2];

export type ProfileSummaryTabProps = {
  me: MeResponse;
  /** Kept by the screen, so it is still chosen when the runner comes back from another tab. */
  period: SummaryPeriod;
  onPeriodChange: (period: SummaryPeriod) => void;
};

/** Distance and the rest of the numbers of a period, compared with the one before it. */
function PeriodSummary({
  period,
  onPeriodChange,
}: Omit<ProfileSummaryTabProps, 'me'>): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const summaryQuery = useMySummaryQuery(period);
  const { current, previous } = summaryQuery.data ?? {};

  const renderNumbers = () => {
    if (summaryQuery.isPending) {
      return (
        <View
          style={styles.section}
          accessible
          accessibilityLabel={t('myProfile.summaryLoading')}
          testID="my-profile-summary-loading"
        >
          <Skeleton width="45%" height={58} />
          <View style={styles.skeletonRow}>
            {SKELETON_TILES.map((tile) => (
              <View key={tile} style={styles.skeletonTile}>
                <Skeleton height={58} borderRadius={radius.md} />
              </View>
            ))}
          </View>
        </View>
      );
    }
    if (summaryQuery.isError || !current || !previous) {
      return (
        <Notice
          icon="alert-circle"
          tone="error"
          message={t('myProfile.summaryError')}
          action={{
            label: t('myProfile.retry'),
            onPress: () => void summaryQuery.refetch(),
            testID: 'my-profile-summary-retry',
          }}
          testID="my-profile-summary-error"
        />
      );
    }

    const [distance, unit] = formatDistanceKm(current.distanceM).split(' ');
    const countDelta = current.activities - previous.activities;
    return (
      <>
        {current.activities === 0 && previous.activities === 0 ? (
          <Text style={styles.secondary} testID="my-profile-empty-period">
            {t('myProfile.emptyPeriod')}
          </Text>
        ) : null}
        <View style={styles.distanceRow}>
          <View
            accessible
            accessibilityLabel={`${t('myProfile.metrics.distance')}: ${distance} ${unit}`}
          >
            <Text style={styles.distanceLabel}>{t('myProfile.metrics.distance')}</Text>
            <Text style={styles.distance} testID="summary-current-distance">
              {distance}
              <Text style={styles.distanceUnit}> {unit}</Text>
            </Text>
          </View>
          <View style={styles.comparison} testID="my-profile-period-comparison">
            <Text style={styles.delta}>
              {t(Math.abs(countDelta) === 1 ? 'myProfile.deltaOne' : 'myProfile.deltaMany', {
                distance: formatSignedDistanceDeltaKm(current.distanceM, previous.distanceM),
                count: formatSignedCountDelta(current.activities, previous.activities),
              })}
            </Text>
            <Text style={styles.distanceLabel}>{t(`myProfile.comparisonHeading.${period}`)}</Text>
          </View>
        </View>
        <StatGrid>
          <StatTile
            compact
            variant="inset"
            label={t('myProfile.metrics.activities')}
            value={String(current.activities)}
            testID="summary-current-activities"
          />
          <StatTile
            compact
            variant="inset"
            label={t('myProfile.metrics.movingTime')}
            value={formatDuration(current.movingTimeS)}
            testID="summary-current-time"
          />
          <StatTile
            compact
            variant="inset"
            label={t('myProfile.metrics.avgPace')}
            value={formatPaceMinPerKm(current.avgPaceSPerKm)}
            testID="summary-current-pace"
          />
          <StatTile
            compact
            variant="inset"
            label={t('myProfile.metrics.elevationGain')}
            value={formatElevationM(current.elevationGainM)}
            testID="summary-current-elevation"
          />
          <StatTile
            compact
            variant="inset"
            label={t('myProfile.metrics.calories')}
            value={formatCaloriesKcal(current.calories)}
            testID="summary-current-calories"
          />
        </StatGrid>
      </>
    );
  };

  return (
    <View style={styles.section}>
      <PillSelector
        accessibilityLabel={t('myProfile.tabs.summary')}
        options={SUMMARY_PERIODS.map((value) => ({
          value,
          label: t(`myProfile.periods.${value}`),
        }))}
        value={period}
        onChange={onPeriodChange}
        testIDPrefix="my-profile-period"
      />
      {renderNumbers()}
    </View>
  );
}

/** P-15, first tab: how the runner is doing. Without activities it says how to start instead. */
export function ProfileSummaryTab({
  me,
  period,
  onPeriodChange,
}: ProfileSummaryTabProps): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, stats } = me;

  return (
    <View style={styles.tab}>
      {!user.isEmailVerified ? (
        <Notice
          icon="mail"
          message={t('myProfile.unverifiedBanner')}
          action={{
            label: t('myProfile.verifyEmailAction'),
            onPress: () =>
              router.push({ pathname: '/(auth)/verify-email', params: { email: user.email } }),
            testID: 'my-profile-verify-email-button',
          }}
          testID="my-profile-unverified-card"
        />
      ) : null}

      {stats.totalActivities === 0 ? (
        <>
          <View style={styles.empty} testID="my-profile-empty-career">
            <SevenCells filled={0} size={132} />
            <Text style={styles.emptyTitle}>{t('myProfile.emptyTitle')}</Text>
            <Text style={[styles.secondary, styles.centered]}>{t('myProfile.emptyCareer')}</Text>
          </View>
          <Button
            label={t('myProfile.recordAction')}
            onPress={() => router.navigate('/(tabs)/record' as Href)}
            fullWidth
            testID="my-profile-record-button"
          />
        </>
      ) : (
        <>
          <PeriodSummary period={period} onPeriodChange={onPeriodChange} />
          <View style={styles.section}>
            <SectionTitle>{t('myProfile.careerTitle')}</SectionTitle>
            <StatGrid>
              <StatTile
                compact
                variant="inset"
                label={t('myProfile.totalActivitiesLabel')}
                value={String(stats.totalActivities)}
                testID="my-profile-total-activities"
              />
              <StatTile
                compact
                variant="inset"
                label={t('myProfile.totalDistanceLabel')}
                value={formatDistanceKm(stats.totalDistanceM)}
                testID="my-profile-total-distance"
              />
              <StatTile
                compact
                variant="inset"
                label={t('myProfile.totalTimeLabel')}
                value={formatDuration(stats.totalTimeS)}
                testID="my-profile-total-time"
              />
            </StatGrid>
          </View>
        </>
      )}

      <ListGroup variant="inset">
        <ListRow
          icon="history"
          label={t('myProfile.historyAction')}
          onPress={() => router.push('/profile/activities')}
          testID="my-profile-history-button"
        />
      </ListGroup>
    </View>
  );
}

const DISTANCE_SIZE = { fontSize: 38, lineHeight: 42 } as const;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    tab: { gap: spacing.lg },
    section: { gap: spacing.md },
    secondary: { ...typography.scale.body, color: colors.text.secondary },
    centered: { textAlign: 'center' },
    skeletonRow: { flexDirection: 'row', gap: spacing.sm },
    skeletonTile: { flex: 1 },
    distanceRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: 2,
    },
    distanceLabel: { ...typography.scale.bodySm, color: colors.text.secondary },
    distance: {
      ...typography.font.extrabold,
      ...typography.tabularNumbers,
      ...DISTANCE_SIZE,
      color: colors.text.primary,
    },
    distanceUnit: { ...typography.font.medium, fontSize: 18 },
    comparison: { alignItems: 'flex-end', flexShrink: 1 },
    delta: {
      ...typography.scale.bodySm,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
    emptyTitle: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
  });
}
