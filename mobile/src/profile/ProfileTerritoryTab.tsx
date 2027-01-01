import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useMyTerritoryQuery, type MeResponse } from '@/api';
import { ListGroup, ListRow, SevenCells, StatGrid, StatTile } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** P-15, second tab: the zones of the runner, with the way to the map and the rankings. */
export function ProfileTerritoryTab({ stats }: { stats: MeResponse['stats'] }): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const territory = useMyTerritoryQuery().data;
  const owned = territory?.zonesOwned ?? stats.zonesOwned;

  return (
    <View style={styles.tab}>
      <View
        style={styles.owned}
        accessible
        accessibilityLabel={`${t('myProfile.ownedZonesLabel')}: ${owned}`}
      >
        <SevenCells filled={owned > 0 ? 7 : 0} size={92} />
        <View style={styles.ownedText}>
          <Text style={styles.ownedCount} testID="my-profile-zones-owned">
            {owned}
          </Text>
          <Text style={styles.ownedLabel}>{t('myProfile.ownedZonesLabel')}</Text>
        </View>
      </View>

      <StatGrid>
        <StatTile
          variant="inset"
          icon="flag"
          label={t('myProfile.zonesConqueredLabel')}
          value={String(territory?.zonesConquered ?? stats.zonesConquered)}
          testID="my-profile-zones-conquered"
        />
        <StatTile
          variant="inset"
          icon="run"
          label={t('myProfile.zonesInProgressLabel')}
          value={territory ? String(territory.zonesInProgress) : null}
          placeholder={t('activities.noValue')}
          testID="my-profile-zones-progress"
        />
        <StatTile
          variant="inset"
          icon="alert-triangle"
          label={t('myProfile.zonesAtRiskLabel')}
          value={territory ? String(territory.zonesAtRisk) : null}
          placeholder={t('activities.noValue')}
          testID="my-profile-zones-risk"
        />
        <StatTile
          variant="inset"
          icon="swords"
          label={t('myProfile.totalStealsLabel')}
          value={String(stats.totalSteals)}
          testID="my-profile-total-steals"
        />
      </StatGrid>

      <ListGroup variant="inset">
        <ListRow
          icon="map"
          label={t('myProfile.openMapAction')}
          onPress={() => router.navigate('/(tabs)/map' as Href)}
          testID="my-profile-map-button"
        />
        <ListRow
          icon="chart-bar"
          label={t('myProfile.rankingsAction')}
          onPress={() => router.push('/leaderboards' as Href)}
          testID="my-profile-rankings-button"
        />
      </ListGroup>
    </View>
  );
}

const COUNT_SIZE = { fontSize: 38, lineHeight: 42 } as const;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    tab: { gap: spacing.lg },
    owned: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg + 2 },
    ownedText: { flexShrink: 1 },
    ownedCount: {
      ...typography.font.extrabold,
      ...typography.tabularNumbers,
      ...COUNT_SIZE,
      color: colors.text.primary,
    },
    ownedLabel: { ...typography.scale.titleSm, color: colors.text.primary },
  });
}
