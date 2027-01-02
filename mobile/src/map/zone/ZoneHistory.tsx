import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useZoneEventsQuery } from '@/api';
import { Button } from '@/components';
import { t } from '@/i18n';
import { useSessionStore } from '@/state';
import { icon, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import {
  zoneHistoryPoints,
  zoneHistoryRows,
  zoneHistoryText,
  type ZoneHistoryType,
} from './zoneHistoryText';
import { formatZoneDate } from './zoneText';

const EVENT_ICONS: Record<ZoneHistoryType, React.ComponentProps<typeof Ionicons>['name']> = {
  stolen: 'swap-horizontal-outline',
  defended: 'shield-checkmark-outline',
  ownership_gained: 'flag-outline',
  lost_inactivity: 'hourglass-outline',
};

/** Width of each grey row while loading, from the design. */
const LOADING_ROW_WIDTHS = ['85%', '73%', '62%'] as const;

/**
 * Block [E] of P-13 (CTZ-54, RF-22): the last changes of the zone. It loads on its own, so a
 * failure here leaves the rest of the zone on screen, and it is hidden when there is no history.
 */
export function ZoneHistory({ h3 }: { h3: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const currentUserId = useSessionStore((state) => state.user?.id);
  const query = useZoneEventsQuery(h3);
  const rows = useMemo(() => zoneHistoryRows(query.data ?? []), [query.data]);

  if (query.data && rows.length === 0) {
    return null;
  }

  return (
    <View style={styles.box} testID="zone-history">
      <Text style={styles.title} accessibilityRole="header">
        {t('zone.history.title')}
      </Text>
      {query.data ? (
        rows.map((event, index) => {
          const text = zoneHistoryText(event, currentUserId);
          const date = formatZoneDate(event.occurredAt);
          const points = zoneHistoryPoints(event);
          return (
            <View
              key={`${event.occurredAt}-${event.type}-${index}`}
              style={[styles.row, index > 0 && styles.rowDivider]}
              accessible
              accessibilityLabel={[text, points, date].filter(Boolean).join(' ')}
              testID={`zone-history-row-${index + 1}`}
            >
              <Ionicons
                name={EVENT_ICONS[event.type]}
                size={icon.size}
                color={colors.text.primary}
              />
              <View style={styles.rowText}>
                <Text style={styles.body}>{text}</Text>
                <Text style={styles.caption}>{date}</Text>
              </View>
              {points ? <Text style={styles.points}>{points}</Text> : null}
            </View>
          );
        })
      ) : query.isError && !query.isFetching ? (
        <View style={styles.error} testID="zone-history-error">
          <Text style={styles.body} accessibilityRole="alert">
            {t('zone.history.loadFailed')}
          </Text>
          <Button
            label={t('zone.history.retry')}
            variant="secondary"
            fullWidth
            onPress={() => void query.refetch()}
            testID="zone-history-retry"
          />
        </View>
      ) : (
        <View
          accessible
          accessibilityLabel={t('zone.history.loading')}
          testID="zone-history-loading"
        >
          {LOADING_ROW_WIDTHS.map((width) => (
            <View key={width} style={styles.row}>
              <View style={styles.loadingIcon} />
              <View style={styles.loadingText}>
                <View style={[styles.loadingLine, { width }]} />
                <View style={styles.loadingDate} />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    box: {
      padding: spacing.lg,
      gap: spacing.xs,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
    },
    title: { ...typography.scale.caption, color: colors.text.secondary },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    rowDivider: { borderTopWidth: 1, borderTopColor: colors.border.subtle },
    rowText: { flex: 1, gap: spacing.xs / 2 },
    body: { ...typography.scale.body, color: colors.text.primary },
    caption: { ...typography.scale.caption, color: colors.text.secondary },
    points: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
      textAlign: 'right',
    },
    error: { gap: spacing.md, paddingTop: spacing.xs },
    loadingIcon: {
      width: icon.size,
      height: icon.size,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
    },
    loadingText: { flex: 1, gap: spacing.sm },
    loadingLine: {
      height: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
    },
    loadingDate: {
      width: '30%',
      height: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
    },
  });
}
