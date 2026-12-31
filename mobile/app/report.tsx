import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { ChoiceChips } from '@/activities';
import {
  getUserErrorMessage,
  isValidUserId,
  REPORT_DETAILS_MAX_LENGTH,
  useCreateReportMutation,
  type ReportReason,
  type ReportTarget,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, SubScreen, TextField } from '@/components';
import { t } from '@/i18n';
import { typography, useTheme, type ColorPalette } from '@/theme';

const TARGETS: readonly ReportTarget[] = ['user', 'activity', 'comment', 'club'];
const REASONS: readonly ReportReason[] = [
  'spam',
  'harassment',
  'cheating',
  'inappropriate',
  'other',
];

// P-33 (CTZ-79): `/report?type=<target>&id=<uuid>`, the same for a runner, an activity, a comment or a club
export default function ReportScreen(): React.JSX.Element {
  const { type, id } = useLocalSearchParams<{ type?: string; id?: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const report = useCreateReportMutation();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const targetType = TARGETS.find((target) => target === type);
  const canReport = targetType !== undefined && isValidUserId(id);

  return (
    <SubScreen
      title={t('report.title')}
      subtitle={targetType ? t(`report.subtitle.${targetType}`) : undefined}
      fallback="/(tabs)/feed"
      errorMessage={canReport ? null : t('report.invalid')}
      testID="report"
    >
      {report.isSuccess ? (
        <Text style={styles.body} accessibilityRole="alert" testID="report-sent">
          {t('report.sent')}
        </Text>
      ) : (
        <>
          <ChoiceChips
            label={t('report.reasonLabel')}
            options={REASONS.map((value) => ({ value, label: t(`report.reasons.${value}`) }))}
            value={reason}
            onChange={setReason}
            disabled={report.isPending}
            testIDPrefix="report-reason"
          />
          <TextField
            label={t('report.detailsLabel')}
            placeholder={t('report.detailsPlaceholder')}
            value={details}
            onChangeText={setDetails}
            maxLength={REPORT_DETAILS_MAX_LENGTH}
            multiline
            testID="report-details"
          />
          {report.isError ? (
            <AuthBanner message={getUserErrorMessage(report.error)} tone="error" />
          ) : null}
          <Button
            label={t('report.send')}
            onPress={() =>
              report.mutate({
                targetType: targetType!,
                targetId: id!,
                reason,
                details: details.trim() || null,
              })
            }
            disabled={reason === null}
            loading={report.isPending}
            fullWidth
            testID="report-send"
          />
        </>
      )}
    </SubScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    body: { ...typography.scale.body, color: colors.text.primary },
  });
}
