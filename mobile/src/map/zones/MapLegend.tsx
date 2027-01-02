import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, Icon } from '@/components';
import { t, type TranslationKey } from '@/i18n';
import { MapButton } from '@/map/base';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { ZoneSwatch, type ZoneSwatchState } from './ZoneSwatch';

export type MapLegendButtonProps = { isOpen: boolean; onPress: () => void };

/** Button of P-07 that opens the legend (CTZ-54). */
export function MapLegendButton({ isOpen, onPress }: MapLegendButtonProps): React.JSX.Element {
  return (
    <MapButton
      label={t('map.legend.open')}
      onPress={onPress}
      isExpanded={isOpen}
      testID="map-legend-button"
    >
      <Icon name="info-circle" />
    </MapButton>
  );
}

export type MapLegendProps = {
  isOpen: boolean;
  onClose: () => void;
  /** From `/settings/public`. Without them the texts do not give a number. */
  conquestThreshold?: number;
  ownershipWindowDays?: number;
};

type LegendRow = { state: ZoneSwatchState; label: TranslationKey; detail: string };

function legendRows(conquestThreshold?: number, ownershipWindowDays?: number): LegendRow[] {
  return [
    { state: 'free', label: 'map.legend.free', detail: t('map.legend.freeDetail') },
    {
      state: 'in_progress',
      label: 'map.legend.inProgress',
      detail:
        conquestThreshold === undefined
          ? t('map.legend.inProgressDetailNoNumber')
          : t('map.legend.inProgressDetail', { count: conquestThreshold }),
    },
    { state: 'conquered', label: 'map.legend.conquered', detail: t('map.legend.conqueredDetail') },
    {
      state: 'owned_by_me',
      label: 'map.legend.ownedByMe',
      detail:
        ownershipWindowDays === undefined
          ? t('map.legend.ownedByMeDetailNoNumber')
          : t('map.legend.ownedByMeDetail', { days: ownershipWindowDays }),
    },
    { state: 'at_risk', label: 'map.legend.atRisk', detail: t('map.legend.atRiskDetail') },
    {
      state: 'owned_by_other',
      label: 'map.legend.ownedByOther',
      detail: t('map.legend.ownedByOtherDetail'),
    },
  ];
}

/** Legend of P-07 (CTZ-54, RF-19): every state with the colors, borders and icons of the map. */
export function MapLegend({
  isOpen,
  onClose,
  conquestThreshold,
  ownershipWindowDays,
}: MapLegendProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <BottomSheet
      isOpen={isOpen}
      title={t('map.legend.title')}
      onClose={onClose}
      testID="map-legend"
    >
      <View>
        {legendRows(conquestThreshold, ownershipWindowDays).map(
          ({ state, label, detail }, index) => (
            <View key={state} style={[styles.row, index > 0 && styles.divider]} accessible>
              <ZoneSwatch state={state} />
              <View style={styles.text}>
                <Text style={styles.label}>{t(label)}</Text>
                <Text style={styles.detail}>{detail}</Text>
              </View>
            </View>
          ),
        )}
      </View>
    </BottomSheet>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 60,
      paddingVertical: spacing.sm,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.border.subtle },
    text: { flex: 1 },
    label: { ...typography.scale.titleSm, color: colors.text.primary },
    detail: { ...typography.scale.bodySm, color: colors.text.secondary },
  });
}
