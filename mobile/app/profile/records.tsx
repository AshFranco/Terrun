import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  getUserErrorMessage,
  useMySummaryQuery,
  usePersonalRecordsQuery,
  type PersonalRecord,
  type RecordType,
  type SummaryPeriod,
} from '@/api';
import { Card, SubScreen } from '@/components';
import { t, type TranslationKey } from '@/i18n';
import { PeriodComparisonCard } from '@/profile';
import { layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime, formatClock, formatDistanceKm } from '@/utils';

const RECORDS: readonly { type: RecordType; label: TranslationKey }[] = [
  { type: 'km1', label: 'records.types.km1' },
  { type: 'km5', label: 'records.types.km5' },
  { type: 'km10', label: 'records.types.km10' },
  { type: 'half_marathon', label: 'records.types.half_marathon' },
  { type: 'marathon', label: 'records.types.marathon' },
  { type: 'longest', label: 'records.types.longest' },
];

function formatRecordValue({ durationS, distanceM }: PersonalRecord): string {
  return durationS !== null ? formatClock(durationS) : formatDistanceKm(distanceM ?? 0);
}

// P-29 (CTZ-79): the best time of each distance, the longest run and the totals of the period
export default function RecordsScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [period, setPeriod] = useState<SummaryPeriod>('month');

  const recordsQuery = usePersonalRecordsQuery();
  const summaryQuery = useMySummaryQuery(period);
  const records = recordsQuery.data ?? [];

  return (
    <SubScreen
      title={t('records.title')}
      subtitle={t('records.subtitle')}
      fallback="/(tabs)/profile"
      isLoading={recordsQuery.isPending}
      errorMessage={recordsQuery.isError ? getUserErrorMessage(recordsQuery.error) : null}
      onRetry={() => void recordsQuery.refetch()}
      testID="records"
    >
      <Card style={styles.card}>
        {records.length === 0 ? (
          <Text style={styles.body} testID="records-empty">
            {t('records.empty')}
          </Text>
        ) : null}
        {RECORDS.map(({ type, label }) => {
          const record = records.find((item) => item.type === type);
          if (!record) {
            return (
              <View key={type} style={styles.row} testID={`record-${type}`}>
                <Text style={styles.label}>{t(label)}</Text>
                <Text style={styles.body}>{t('records.none')}</Text>
              </View>
            );
          }

          const value = formatRecordValue(record);
          const date = formatActivityDateTime(record.achievedAt);
          return (
            <Pressable
              key={type}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel={`${t(label)}: ${value}, ${date}`}
              accessibilityHint={t('records.openHint')}
              onPress={() => router.push(`/activity/${record.activityId}` as Href)}
              testID={`record-${type}`}
            >
              <View style={styles.copy}>
                <Text style={styles.label}>{t(label)}</Text>
                <Text style={styles.caption}>{date}</Text>
              </View>
              <Text style={styles.value}>{value}</Text>
            </Pressable>
          );
        })}
      </Card>
      <PeriodComparisonCard
        period={period}
        onSelectPeriod={setPeriod}
        summary={summaryQuery.data}
        isLoading={summaryQuery.isPending}
        isError={summaryQuery.isError}
        onRetry={() => void summaryQuery.refetch()}
      />
    </SubScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.sm },
    row: {
      minHeight: layout.minTouchTargetSize,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    copy: { flex: 1 },
    label: { ...typography.scale.label, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
    caption: { ...typography.scale.caption, color: colors.text.secondary },
    value: {
      ...typography.scale.titleMd,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
  });
}
