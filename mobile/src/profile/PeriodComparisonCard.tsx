import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { SummaryPeriod, SummaryResponse } from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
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

export type PeriodComparisonCardProps = {
  period: SummaryPeriod;
  onSelectPeriod: (next: SummaryPeriod) => void;
  summary: SummaryResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
};

export function PeriodComparisonCard({
  period,
  onSelectPeriod,
  summary,
  isLoading,
  isError,
  onRetry,
}: PeriodComparisonCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const current = summary?.current;
  const previous = summary?.previous;
  const isPeriodEmpty =
    Boolean(current && previous) && current!.activities === 0 && previous!.activities === 0;

  return (
    <Card style={styles.card}>
      <Text style={styles.sectionTitle}>{t('myProfile.summaryTitle')}</Text>
      <Text style={styles.subtitle}>{t('myProfile.summarySubtitle')}</Text>

      <View style={styles.periodSelector} accessibilityRole="radiogroup">
        {SUMMARY_PERIODS.map((option) => {
          const selected = option === period;
          const label = t(`myProfile.periods.${option}`);
          return (
            <Pressable
              key={option}
              testID={`my-profile-period-${option}`}
              onPress={() => onSelectPeriod(option)}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              style={[styles.periodChip, selected && styles.periodChipSelected]}
            >
              <Text style={[styles.periodChipText, selected && styles.periodChipTextSelected]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.centeredBox} testID="my-profile-summary-loading">
          <ActivityIndicator size="small" color={colors.brand.primary} />
          <Text style={styles.subtitle}>{t('myProfile.summaryLoading')}</Text>
        </View>
      ) : isError || !current || !previous ? (
        <View style={styles.errorStack}>
          <AuthBanner message={t('myProfile.summaryError')} tone="error" />
          <Button
            label={t('myProfile.retry')}
            variant="secondary"
            onPress={onRetry}
            fullWidth
            testID="my-profile-summary-retry"
          />
        </View>
      ) : (
        <View style={styles.metricsSection}>
          {isPeriodEmpty ? (
            <Text style={styles.emptyNotice} testID="my-profile-empty-period">
              {t('myProfile.emptyPeriod')}
            </Text>
          ) : null}

          <View style={styles.metricGrid}>
            <View style={styles.metricTile}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.distance')}</Text>
              <Text style={styles.metricValue} testID="summary-current-distance">
                {formatDistanceKm(current.distanceM)}
              </Text>
            </View>
            <View style={styles.metricTile}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.activities')}</Text>
              <Text style={styles.metricValue} testID="summary-current-activities">
                {current.activities}
              </Text>
            </View>
            <View style={styles.metricTile}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.movingTime')}</Text>
              <Text style={styles.metricValue} testID="summary-current-time">
                {formatDuration(current.movingTimeS)}
              </Text>
            </View>
            <View style={styles.metricTile}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.avgPace')}</Text>
              <Text style={styles.metricValue} testID="summary-current-pace">
                {formatPaceMinPerKm(current.avgPaceSPerKm)}
              </Text>
            </View>
            <View style={styles.metricTile}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.elevationGain')}</Text>
              <Text style={styles.metricValue} testID="summary-current-elevation">
                {formatElevationM(current.elevationGainM)}
              </Text>
            </View>
            <View style={styles.metricTile}>
              <Text style={styles.metricLabel}>{t('myProfile.metrics.calories')}</Text>
              <Text style={styles.metricValue} testID="summary-current-calories">
                {formatCaloriesKcal(current.calories)}
              </Text>
            </View>
          </View>

          <View style={styles.comparisonBox} testID="my-profile-period-comparison">
            <Text style={styles.comparisonTitle}>{t(`myProfile.comparisonHeading.${period}`)}</Text>
            <Text style={styles.comparisonText}>
              {t('myProfile.previousTotalsLine', {
                distance: formatDistanceKm(previous.distanceM),
                activities: previous.activities,
              })}
            </Text>
            <Text style={styles.comparisonText}>
              {t('myProfile.deltaDistanceLine', {
                delta: formatSignedDistanceDeltaKm(current.distanceM, previous.distanceM),
              })}
            </Text>
            <Text style={styles.comparisonText}>
              {t('myProfile.deltaActivitiesLine', {
                delta: formatSignedCountDelta(current.activities, previous.activities),
              })}
            </Text>
          </View>
        </View>
      )}
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    periodSelector: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    periodChip: {
      flex: 1,
      minHeight: layout.minTouchTargetSize,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
    },
    periodChipSelected: {
      borderWidth: 2,
      borderColor: colors.brand.primary,
      backgroundColor: colors.brand.primary,
    },
    periodChipText: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    periodChipTextSelected: {
      color: colors.brand.onPrimary,
      fontWeight: typography.weight.bold,
    },
    centeredBox: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.lg,
      gap: spacing.sm,
    },
    errorStack: {
      gap: spacing.sm,
    },
    metricsSection: {
      gap: spacing.md,
    },
    emptyNotice: {
      ...typography.scale.body,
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
      fontVariant: [...typography.tabularNumbers.fontVariant],
      color: colors.text.primary,
    },
    comparisonBox: {
      padding: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
      gap: spacing.xs,
    },
    comparisonTitle: {
      ...typography.scale.label,
      color: colors.text.primary,
      fontWeight: typography.weight.bold,
    },
    comparisonText: {
      ...typography.scale.body,
      fontVariant: [...typography.tabularNumbers.fontVariant],
      color: colors.text.secondary,
    },
  });
}
