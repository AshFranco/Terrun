import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import type { ActivityZone } from '@/api';
import { BottomSheet, ListGroup, ListRow } from '@/components';
import { t } from '@/i18n';
import { SUB_CELLS_PER_ZONE } from '@/map/zone/zoneGeometry';

/** Conquered zones first, and then the ones with more cells. */
export function sortActivityZones(zones: readonly ActivityZone[]): ActivityZone[] {
  return [...zones].sort(
    (a, b) => Number(b.isNewConquest) - Number(a.isNewConquest) || b.cellsVisited - a.cellsVisited,
  );
}

export type ActivityZonesSheetProps = {
  isOpen: boolean;
  zones: readonly ActivityZone[];
  onOpenZone: (h3: string) => void;
  onClose: () => void;
};

/** Zones that the runner went through in one activity. */
export function ActivityZonesSheet({
  isOpen,
  zones,
  onOpenZone,
  onClose,
}: ActivityZonesSheetProps): React.JSX.Element {
  return (
    <BottomSheet
      isOpen={isOpen}
      title={t('activities.summary.territoryTitle')}
      onClose={onClose}
      hasOwnList
      testID="activity-zones-sheet"
    >
      <ScrollView style={styles.list}>
        <ListGroup variant="plain">
          {sortActivityZones(zones).map((zone, index) => {
            const label = t(
              zone.isNewConquest ? 'activities.zones.conquered' : 'activities.zones.visited',
            );
            const detail = t('activities.zones.cells', {
              visited: zone.cellsVisited,
              total: SUB_CELLS_PER_ZONE,
            });
            return (
              <ListRow
                key={zone.h3}
                icon={zone.isNewConquest ? 'circle-check' : 'run'}
                label={label}
                detail={detail}
                onPress={() => onOpenZone(zone.h3)}
                accessibilityLabel={t('activities.zones.openAction', {
                  zone: label,
                  cells: detail,
                })}
                testID={`activity-zone-${index + 1}`}
              />
            );
          })}
        </ListGroup>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ list: { flexShrink: 1 } });
