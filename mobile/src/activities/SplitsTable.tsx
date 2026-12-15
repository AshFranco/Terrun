import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ActivitySplit } from '@/api';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDistanceKm, formatDuration, formatElevationM, formatPaceMinPerKm } from '@/utils';

export type SplitsTableProps = {
  splits: readonly ActivitySplit[];
};

/** Per-kilometer table with the official values of `GET /activities/{id}/splits`. */
export function SplitsTable({ splits }: SplitsTableProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.table} testID="activity-splits-table">
      <View style={[styles.row, styles.headerRow]}>
        <Text style={[styles.cell, styles.numberCell, styles.headerText]}>
          {t('activities.detail.splitNumber')}
        </Text>
        <Text style={[styles.cell, styles.headerText]}>{t('activities.detail.splitDistance')}</Text>
        <Text style={[styles.cell, styles.headerText]}>{t('activities.detail.splitTime')}</Text>
        <Text style={[styles.cell, styles.headerText]}>{t('activities.detail.splitPace')}</Text>
        <Text style={[styles.cell, styles.headerText]}>
          {t('activities.detail.splitElevation')}
        </Text>
      </View>
      {splits.map((split) => (
        <View key={split.number} style={styles.row} testID={`activity-split-${split.number}`}>
          <Text style={[styles.cell, styles.numberCell, styles.bodyText]}>{split.number}</Text>
          <Text style={[styles.cell, styles.bodyText]}>{formatDistanceKm(split.distanceM)}</Text>
          <Text style={[styles.cell, styles.bodyText]}>{formatDuration(split.durationS)}</Text>
          <Text style={[styles.cell, styles.bodyText]}>{formatPaceMinPerKm(split.paceSPerKm)}</Text>
          <Text style={[styles.cell, styles.bodyText]}>
            {split.elevationM === null
              ? t('activities.noValue')
              : formatElevationM(split.elevationM)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    table: {
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border.subtle,
    },
    headerRow: {
      borderTopWidth: 0,
      backgroundColor: colors.background.surface,
    },
    cell: {
      flex: 1,
    },
    numberCell: {
      flex: 0.6,
    },
    headerText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    bodyText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
  });
}
