import React, { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import {
  ApiError,
  getUserErrorMessage,
  useCreateShoeMutation,
  useDeleteShoeMutation,
  useShoesQuery,
  useUpdateShoeMutation,
  type Shoe,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card, SubScreen } from '@/components';
import { ShoeCard, ShoeForm } from '@/equipment';
import { t } from '@/i18n';
import { spacing, typography, useTheme } from '@/theme';

const NEW_SHOE = 'new';

// P-28 (CTZ-79): the shoes of the runner and how worn they are
export default function ShoesScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const shoesQuery = useShoesQuery();
  const createShoe = useCreateShoeMutation();
  const updateShoe = useUpdateShoeMutation();
  const deleteShoe = useDeleteShoeMutation();

  // The id of the shoe being edited, or NEW_SHOE while adding one
  const [editing, setEditing] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shoes = shoesQuery.data ?? [];
  const active = shoes.filter((shoe) => shoe.retiredAt === null);
  const retired = shoes.filter((shoe) => shoe.retiredAt !== null);
  const isBusy = createShoe.isPending || updateShoe.isPending || deleteShoe.isPending;

  const run = async (action: () => Promise<unknown>, businessRuleMessage?: string) => {
    setErrorMessage(null);
    try {
      await action();
      setEditing(null);
    } catch (error) {
      const isBusinessRule = error instanceof ApiError && error.code === 'BUSINESS_RULE_VIOLATION';
      setErrorMessage(
        isBusinessRule && businessRuleMessage ? businessRuleMessage : getUserErrorMessage(error),
      );
    }
  };

  const confirmDelete = (shoe: Shoe) =>
    Alert.alert(
      t('shoes.deleteConfirm.title'),
      t('shoes.deleteConfirm.message', { name: shoe.nickname ?? `${shoe.brand} ${shoe.model}` }),
      [
        { text: t('shoes.deleteConfirm.cancel'), style: 'cancel' },
        {
          text: t('shoes.deleteConfirm.confirm'),
          style: 'destructive',
          onPress: () =>
            void run(() => deleteShoe.mutateAsync(shoe.id), t('shoes.deleteWithActivities')),
        },
      ],
      { cancelable: true },
    );

  const renderShoe = (shoe: Shoe) =>
    editing === shoe.id ? (
      <ShoeForm
        key={shoe.id}
        shoe={shoe}
        isSaving={updateShoe.isPending}
        onSave={(patch) => void run(() => updateShoe.mutateAsync({ id: shoe.id, patch }))}
        onCancel={() => setEditing(null)}
      />
    ) : (
      <ShoeCard
        key={shoe.id}
        shoe={shoe}
        isBusy={isBusy}
        onMakeDefault={() =>
          void run(() => updateShoe.mutateAsync({ id: shoe.id, patch: { isDefault: true } }))
        }
        onEdit={() => setEditing(shoe.id)}
        onToggleRetired={() =>
          void run(() =>
            updateShoe.mutateAsync({ id: shoe.id, patch: { isRetired: shoe.retiredAt === null } }),
          )
        }
        onDelete={() => confirmDelete(shoe)}
      />
    );

  return (
    <SubScreen
      title={t('shoes.title')}
      subtitle={t('shoes.subtitle')}
      fallback="/(tabs)/profile"
      isLoading={shoesQuery.isPending}
      errorMessage={shoesQuery.isError ? getUserErrorMessage(shoesQuery.error) : null}
      onRetry={() => void shoesQuery.refetch()}
      testID="shoes"
    >
      {errorMessage ? <AuthBanner message={errorMessage} tone="error" /> : null}
      {editing === NEW_SHOE ? (
        <ShoeForm
          isSaving={createShoe.isPending}
          onSave={(request) =>
            void run(() => createShoe.mutateAsync({ ...request, isDefault: active.length === 0 }))
          }
          onCancel={() => setEditing(null)}
        />
      ) : (
        <Button
          label={t('shoes.add')}
          onPress={() => setEditing(NEW_SHOE)}
          disabled={isBusy}
          fullWidth
          testID="shoes-add"
        />
      )}
      {shoes.length === 0 && editing !== NEW_SHOE ? (
        <Card style={styles.empty} testID="shoes-empty">
          <Text style={[styles.heading, { color: colors.text.primary }]}>
            {t('shoes.emptyTitle')}
          </Text>
          <Text style={[styles.body, { color: colors.text.secondary }]}>
            {t('shoes.emptySubtitle')}
          </Text>
        </Card>
      ) : null}
      {active.map(renderShoe)}
      {retired.length > 0 ? (
        <Text style={[styles.heading, { color: colors.text.primary }]} accessibilityRole="header">
          {t('shoes.retiredTitle')}
        </Text>
      ) : null}
      {retired.map(renderShoe)}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  empty: { padding: spacing.lg, gap: spacing.sm },
  heading: { ...typography.scale.titleMd },
  body: { ...typography.scale.body },
});
