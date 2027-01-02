import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useZoneEventsQuery } from '@/api';
import { Button } from '@/components';
import { t } from '@/i18n';
import { icon, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import {
  visibleZoneEvents,
  zoneEventPoints,
  zoneEventText,
  type OwnershipEventType,
} from './zoneHistoryText';
import { formatZoneDate } from './zoneText';

const EVENT_ICONS: Record<OwnershipEventType, React.ComponentProps<typeof Ionicons>['name']> = {
  stolen: 'swap-horizontal-outline',
  defended: 'shield-checkmark-outline',
  ownership_gained: 'flag-outline',
  lost_inactivity: 'hourglass-outline',
};

/** Widths of the grey lines while loading, so the three rows do not look like a table. */
const LOADING_LINES = ['82%', '70%', '58%'] as const;

export type ZoneHistoryProps = { h3: string; currentUserId: string | undefined };

/**
 * History block of P-13 (CTZ-54, RF-22): who took, stole, defended or lost the zone. It loads and
 * fails on its own, and a zone without movements shows nothing (design approved on 30/12).
 */
export function ZoneHistory({ h3, currentUserId }: ZoneHistoryProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const query = useZoneEventsQuery(h3);
  const events = useMemo(() => visibleZoneEvents(query.data ?? []), [query.data]);

  if (query.data && events.length === 0) {
    return null;
  }

  return (
    <View style={styles.box} testID="zone-history">
      <Text style={styles.title} accessibilityRole="header">
        {t('zone.history.title')}
      </Text>
      {query.data ? (
        events.map((event, index) => {
          const text = zoneEventText(event, currentUserId);
          const points = zoneEventPoints(event);
          const date = formatZoneDate(event.occurredAt);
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
            {t('zone.history.loadError')}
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
          {LOADING_LINES.map((width) => (
            <View key={width} style={styles.row}>
              <View style={styles.loadingIcon} />
              <View style={styles.rowText}>
                <View style={[styles.loadingLine, { width }]} />
                <View style={[styles.loadingLine, styles.loadingDate]} />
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
      alignItems: 'flex-start',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    rowDivider: { borderTopWidth: 1, borderTopColor: colors.border.subtle },
    rowText: { flex: 1, gap: spacing.xs },
    body: { ...typography.scale.body, color: colors.text.primary },
    caption: { ...typography.scale.caption, color: colors.text.secondary },
    points: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    error: { gap: spacing.md, paddingTop: spacing.sm },
    loadingIcon: {
      width: icon.size,
      height: icon.size,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
    },
    loadingLine: {
      height: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
    },
    loadingDate: { width: '28%', height: spacing.sm },
  });
}
