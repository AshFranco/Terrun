import React, { useMemo } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { overlay, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Button } from './Button';

export type ConfirmDialogProps = {
  visible: boolean;
  /** Already-translated texts: callers pass `t('...')`. */
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  /** Also runs on Android's back button: cancelling never changes anything. */
  onCancel: () => void;
  /** Shows a spinner on the confirm button and ignores presses while the action runs. */
  confirming?: boolean;
  testID?: string;
};

/**
 * A two-button confirmation over a black veil (`overlay.scrim`), e.g. P-08 state 8. The confirm
 * button is the only accent; cancel is secondary and closes without side effects.
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  confirming = false,
  testID,
}: ConfirmDialogProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.root} testID={testID}>
        <View style={styles.scrim} testID={testID ? `${testID}-scrim` : undefined} />
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.body}>{body}</Text>
          <Button
            label={confirmLabel}
            onPress={onConfirm}
            loading={confirming}
            fullWidth
            testID={testID ? `${testID}-confirm` : undefined}
          />
          <Button
            label={cancelLabel}
            onPress={onCancel}
            variant="secondary"
            disabled={confirming}
            fullWidth
            testID={testID ? `${testID}-cancel` : undefined}
          />
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, justifyContent: 'center', padding: spacing.xl },
    scrim: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: overlay.scrim,
      opacity: overlay.scrimOpacity,
    },
    dialog: {
      backgroundColor: colors.background.surface,
      borderColor: colors.border.subtle,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: radius.lg,
      padding: spacing.xl,
      gap: spacing.md,
    },
    title: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
  });
}
