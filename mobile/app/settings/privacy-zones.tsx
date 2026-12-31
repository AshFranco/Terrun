import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import {
  getUserErrorMessage,
  useBlockedUsersQuery,
  useCreatePrivacyZoneMutation,
  useDeletePrivacyZoneMutation,
  usePrivacyZonesQuery,
  useUnblockUserMutation,
  type PrivacyZone,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card, SubScreen } from '@/components';
import { t } from '@/i18n';
import { PrivacyZonePicker } from '@/privacy';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

// Same limit as the API (LLD §3.3, CTZ-75)
const MAX_PRIVACY_ZONES = 5;

// P-31 (CTZ-79): the places hidden from the routes that others see, and the blocked runners
export default function PrivacyZonesScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const zonesQuery = usePrivacyZonesQuery();
  const blockedQuery = useBlockedUsersQuery();
  const createZone = useCreatePrivacyZoneMutation();
  const deleteZone = useDeletePrivacyZoneMutation();
  const unblock = useUnblockUserMutation();
  const [isPicking, setIsPicking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    setErrorMessage(null);
    try {
      await action();
      setIsPicking(false);
    } catch (error) {
      setErrorMessage(getUserErrorMessage(error));
    }
  };

  const confirmDelete = (zone: PrivacyZone) =>
    Alert.alert(
      t('privacy.zones.deleteConfirm.title'),
      t('privacy.zones.deleteConfirm.message', { name: zone.name }),
      [
        { text: t('privacy.zones.cancel'), style: 'cancel' },
        {
          text: t('privacy.zones.delete'),
          style: 'destructive',
          onPress: () => void run(() => deleteZone.mutateAsync(zone.id)),
        },
      ],
      { cancelable: true },
    );

  if (isPicking) {
    return (
      <PrivacyZonePicker
        isSaving={createZone.isPending}
        errorMessage={errorMessage}
        onSave={(request) => void run(() => createZone.mutateAsync(request))}
        onCancel={() => {
          setErrorMessage(null);
          setIsPicking(false);
        }}
      />
    );
  }

  const zones = zonesQuery.data ?? [];
  const blocked = blockedQuery.data ?? [];

  return (
    <SubScreen
      title={t('privacy.title')}
      subtitle={t('privacy.subtitle')}
      fallback="/(tabs)/profile"
      isLoading={zonesQuery.isPending}
      errorMessage={zonesQuery.isError ? getUserErrorMessage(zonesQuery.error) : null}
      onRetry={() => void zonesQuery.refetch()}
      testID="privacy"
    >
      {errorMessage ? <AuthBanner message={errorMessage} tone="error" /> : null}
      <Card style={styles.card}>
        <Text style={styles.heading}>{t('privacy.zones.title')}</Text>
        {zones.length === 0 ? (
          <Text style={styles.body} testID="privacy-zones-empty">
            {t('privacy.zones.empty')}
          </Text>
        ) : null}
        {zones.map((zone) => (
          <View key={zone.id} style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.name}>{zone.name}</Text>
              <Text style={styles.body}>{t('privacy.zones.radius', { meters: zone.radiusM })}</Text>
            </View>
            <Button
              label={t('privacy.zones.delete')}
              accessibilityLabel={t('privacy.zones.deleteAccessibility', { name: zone.name })}
              variant="ghost"
              onPress={() => confirmDelete(zone)}
              disabled={deleteZone.isPending}
              testID={`privacy-zone-${zone.id}-delete`}
            />
          </View>
        ))}
        {zones.length < MAX_PRIVACY_ZONES ? (
          <Button
            label={t('privacy.zones.add')}
            onPress={() => {
              setErrorMessage(null);
              setIsPicking(true);
            }}
            fullWidth
            testID="privacy-zones-add"
          />
        ) : (
          <Text style={styles.body} testID="privacy-zones-full">
            {t('privacy.zones.full', { max: MAX_PRIVACY_ZONES })}
          </Text>
        )}
        <Text style={styles.body}>{t('privacy.zones.territoryNote')}</Text>
      </Card>
      <Card style={styles.card}>
        <Text style={styles.heading}>{t('privacy.blocked.title')}</Text>
        {blockedQuery.isError ? (
          <Button
            label={t('privacy.blocked.retry')}
            variant="secondary"
            onPress={() => void blockedQuery.refetch()}
            fullWidth
            testID="blocked-retry"
          />
        ) : blockedQuery.isSuccess && blocked.length === 0 ? (
          <Text style={styles.body} testID="blocked-empty">
            {t('privacy.blocked.empty')}
          </Text>
        ) : null}
        {blocked.map((runner) => (
          <View key={runner.id} style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.name}>{runner.displayName}</Text>
              <Text style={styles.body}>@{runner.handle}</Text>
            </View>
            <Button
              label={t('privacy.blocked.unblock')}
              accessibilityLabel={t('privacy.blocked.unblockAccessibility', {
                handle: runner.handle,
              })}
              variant="ghost"
              onPress={() => void run(() => unblock.mutateAsync(runner.id))}
              disabled={unblock.isPending}
              testID={`blocked-${runner.id}-unblock`}
            />
          </View>
        ))}
      </Card>
    </SubScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    heading: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
    name: { ...typography.scale.label, color: colors.text.primary },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    copy: { flex: 1 },
  });
}
