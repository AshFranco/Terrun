import React, { useMemo } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { resolveUploadErrorMessage } from './uploadPolicy';
import type { UploadQueueEntry } from './uploadTypes';

export type PendingUploadsCardProps = {
  entries: readonly UploadQueueEntry[];
  onRetryNow: () => void;
  onDiscardFailed: (clientId: string) => void;
};

/**
 * Compact queue status card for `P-10` / `P-08` (`CTZ-34 2/2`, `RF-16`).
 * Renders nothing when the signed-in runner has no pending or failed uploads. Uses secondary and
 * neutral ghost buttons so it never competes with a screen's primary cyan action (manual p. 16).
 */
export function PendingUploadsCard({
  entries,
  onRetryNow,
  onDiscardFailed,
}: PendingUploadsCardProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (entries.length === 0) {
    return null;
  }

  const activeEntries = entries.filter(
    (entry) => entry.status === 'queued' || entry.status === 'uploading',
  );
  const failedEntries = entries.filter((entry) => entry.status === 'failed');
  const isUploading = activeEntries.some((entry) => entry.status === 'uploading');

  const heading =
    activeEntries.length === 1
      ? t('uploadQueue.pendingTitleOne')
      : activeEntries.length > 1
        ? t('uploadQueue.pendingTitleMany', { count: activeEntries.length })
        : t('uploadQueue.failedTitle');

  const handleDiscardPress = (clientId: string) => {
    Alert.alert(
      t('uploadQueue.discardConfirmTitle'),
      t('uploadQueue.discardConfirmMessage'),
      [
        { text: t('uploadQueue.discardCancelAction'), style: 'cancel' },
        {
          text: t('uploadQueue.discardConfirmAction'),
          style: 'destructive',
          onPress: () => onDiscardFailed(clientId),
        },
      ],
      { cancelable: true },
    );
  };

  return (
    <Card style={styles.card} testID="pending-uploads-card">
      <View style={styles.headerBlock}>
        <Text style={styles.title}>{heading}</Text>
        {activeEntries.length > 0 ? (
          <Text style={styles.body} testID="pending-uploads-status">
            {isUploading ? t('uploadQueue.uploadingBody') : t('uploadQueue.waitingConnectionBody')}
          </Text>
        ) : null}
      </View>

      {activeEntries.length > 0 ? (
        <Button
          label={t('uploadQueue.retryNow')}
          variant="secondary"
          disabled={isUploading}
          loading={isUploading}
          onPress={onRetryNow}
          testID="pending-uploads-retry-button"
        />
      ) : null}

      {failedEntries.map((entry) => (
        <View
          key={entry.clientId}
          style={styles.failedRow}
          testID={`pending-upload-failed-${entry.clientId}`}
        >
          <Text style={styles.failedMessage}>{resolveUploadErrorMessage(entry.lastErrorCode)}</Text>
          <Button
            label={t('uploadQueue.discard')}
            variant="ghost"
            tone="neutral"
            onPress={() => handleDiscardPress(entry.clientId)}
            testID={`pending-upload-discard-${entry.clientId}`}
          />
        </View>
      ))}
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      gap: spacing.sm,
      borderColor: colors.border.strong,
    },
    headerBlock: {
      gap: spacing.xs,
    },
    title: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    body: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    failedRow: {
      gap: spacing.xs,
      paddingTop: spacing.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border.subtle,
    },
    failedMessage: {
      ...typography.scale.caption,
      color: colors.text.primary,
    },
  });
}
