import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import { getUserErrorMessage } from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type PagedCardProps<TItem> = {
  title?: string;
  query: {
    data?: { pages: { items: TItem[] }[] };
    error: Error | null;
    isPending: boolean;
    isError: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => unknown;
    refetch: () => unknown;
  };
  emptyMessage: string;
  renderItem: (item: TItem) => React.ReactNode;
  children?: React.ReactNode;
  testID: string;
};

/** A card with a list read page by page: loading, error with retry, empty and «Ver más». */
export function PagedCard<TItem>({
  title,
  query,
  emptyMessage,
  renderItem,
  children,
  testID,
}: PagedCardProps<TItem>): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Card style={styles.card} testID={testID}>
      {title ? <Text style={styles.heading}>{title}</Text> : null}
      {children}
      {query.isPending ? (
        <ActivityIndicator size="small" color={colors.brand.primary} />
      ) : query.isError ? (
        <>
          <AuthBanner message={getUserErrorMessage(query.error)} tone="error" />
          <Button
            label={t('subScreen.retry')}
            variant="secondary"
            onPress={() => void query.refetch()}
            fullWidth
            testID={`${testID}-retry`}
          />
        </>
      ) : items.length === 0 ? (
        <Text style={styles.body} testID={`${testID}-empty`}>
          {emptyMessage}
        </Text>
      ) : (
        items.map(renderItem)
      )}
      {query.hasNextPage && !query.isError ? (
        <Button
          label={t('social.loadMore')}
          variant="secondary"
          onPress={() => void query.fetchNextPage()}
          loading={query.isFetchingNextPage}
          fullWidth
          testID={`${testID}-more`}
        />
      ) : null}
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    heading: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
  });
}
