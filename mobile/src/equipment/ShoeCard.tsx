import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Shoe } from '@/api';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDistanceKm, formatWholeNumber } from '@/utils';

const METERS_PER_KM = 1000;
const FULL_PERCENT = 100;

export type ShoeCardProps = {
  shoe: Shoe;
  isBusy: boolean;
  onMakeDefault: () => void;
  onEdit: () => void;
  onToggleRetired: () => void;
  onDelete: () => void;
};

export function ShoeCard({
  shoe,
  isBusy,
  onMakeDefault,
  onEdit,
  onToggleRetired,
  onDelete,
}: ShoeCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isRetired = shoe.retiredAt !== null;
  const fullName = `${shoe.brand} ${shoe.model}`;
  const name = shoe.nickname ?? fullName;
  const percent = Math.min(
    FULL_PERCENT,
    Math.round((shoe.totalDistanceM / (shoe.retirementKm * METERS_PER_KM)) * FULL_PERCENT),
  );
  const wear = t('shoes.wear', {
    distance: formatDistanceKm(shoe.totalDistanceM),
    limit: `${formatWholeNumber(shoe.retirementKm)} km`,
  });

  return (
    <Card style={styles.card} testID={`shoe-${shoe.id}`}>
      <Text style={styles.name}>{name}</Text>
      {shoe.nickname ? <Text style={styles.caption}>{fullName}</Text> : null}
      {shoe.isDefault ? <Text style={styles.badge}>{t('shoes.defaultBadge')}</Text> : null}
      <View
        style={styles.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={wear}
        accessibilityValue={{ min: 0, max: FULL_PERCENT, now: percent }}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <Text style={styles.caption}>{wear}</Text>
      {shoe.needsReplacement && !isRetired ? (
        <Text style={styles.notice} testID={`shoe-${shoe.id}-worn`}>
          {t('shoes.needsReplacement')}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {!shoe.isDefault && !isRetired ? (
          <Button
            label={t('shoes.makeDefault')}
            accessibilityLabel={t('shoes.accessibility.makeDefault', { name })}
            variant="secondary"
            onPress={onMakeDefault}
            disabled={isBusy}
            fullWidth
            testID={`shoe-${shoe.id}-default`}
          />
        ) : null}
        <Button
          label={t('shoes.edit')}
          accessibilityLabel={t('shoes.accessibility.edit', { name })}
          variant="secondary"
          onPress={onEdit}
          disabled={isBusy}
          fullWidth
          testID={`shoe-${shoe.id}-edit`}
        />
        <Button
          label={t(isRetired ? 'shoes.reactivate' : 'shoes.retire')}
          accessibilityLabel={t(
            isRetired ? 'shoes.accessibility.reactivate' : 'shoes.accessibility.retire',
            { name },
          )}
          variant="ghost"
          onPress={onToggleRetired}
          disabled={isBusy}
          fullWidth
          testID={`shoe-${shoe.id}-retire`}
        />
        <Button
          label={t('shoes.delete')}
          accessibilityLabel={t('shoes.accessibility.delete', { name })}
          variant="ghost"
          tone="neutral"
          onPress={onDelete}
          disabled={isBusy}
          fullWidth
          testID={`shoe-${shoe.id}-delete`}
        />
      </View>
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.sm },
    name: { ...typography.scale.titleMd, color: colors.text.primary },
    caption: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    badge: { ...typography.scale.label, color: colors.brand.primary },
    notice: { ...typography.scale.label, color: colors.text.primary },
    track: {
      height: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.border.subtle,
      overflow: 'hidden',
    },
    fill: { height: '100%', borderRadius: radius.full, backgroundColor: colors.brand.primary },
    actions: { gap: spacing.xs, marginTop: spacing.xs },
  });
}
