import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ActivityResponse } from '@/api';
import { Button } from '@/components';
import { t } from '@/i18n';
import { SUB_CELLS_PER_ZONE } from '@/map/zone/zoneGeometry';
import { icon, layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** A long run crosses dozens of zones; the rest opens on demand. */
export const TERRITORY_ZONES_PREVIEW = 5;

export type TerritoryZoneListProps = {
  zones: NonNullable<ActivityResponse['territory']>['zones'];
};

/**
 * P-09 (CTZ-44): cells of each zone visited **by this run**, not the runner's total. A zone can
 * read «Conquista nueva» with fewer than 5 cells when earlier runs had visited the others (MT-07).
 */
export function TerritoryZoneList({ zones }: TerritoryZoneListProps): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [isExpanded, setIsExpanded] = useState(false);
  // New conquests first, then the zones with more cells; ties keep the order of the API.
  const sortedZones = useMemo(
    () =>
      [...zones].sort(
        (a, b) =>
          Number(b.isNewConquest) - Number(a.isNewConquest) || b.cellsVisited - a.cellsVisited,
      ),
    [zones],
  );
  const visibleZones = isExpanded ? sortedZones : sortedZones.slice(0, TERRITORY_ZONES_PREVIEW);

  return (
    <View testID="activity-summary-zone-list">
      {visibleZones.map((zone) => {
        const title = zone.isNewConquest
          ? t('activities.summary.zoneConquered')
          : t('activities.summary.zoneVisited');
        const cells = t('activities.summary.zoneCells', {
          visited: zone.cellsVisited,
          total: SUB_CELLS_PER_ZONE,
        });
        return (
          <Pressable
            key={zone.h3}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => router.push(`/zone/${zone.h3}` as Href)}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${cells}`}
            accessibilityHint={t('activities.summary.zoneOpenHint')}
            testID={`activity-summary-zone-${zone.h3}`}
          >
            <Ionicons
              name={zone.isNewConquest ? 'checkmark-circle-outline' : 'footsteps-outline'}
              size={icon.size}
              color={zone.isNewConquest ? colors.territory.own : colors.text.secondary}
            />
            <View style={styles.rowText}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.cells}>{cells}</Text>
            </View>
            <Ionicons name="chevron-forward" size={icon.size} color={colors.text.secondary} />
          </Pressable>
        );
      })}
      {zones.length > TERRITORY_ZONES_PREVIEW ? (
        <Button
          label={
            isExpanded
              ? t('activities.summary.showFewerZones')
              : t('activities.summary.showAllZones', { count: zones.length })
          }
          variant="ghost"
          onPress={() => setIsExpanded((current) => !current)}
          testID="activity-summary-zones-toggle"
        />
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: layout.minTouchTargetSize,
      paddingVertical: spacing.sm,
    },
    rowPressed: {
      opacity: 0.7,
    },
    rowText: {
      flex: 1,
    },
    title: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    cells: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
