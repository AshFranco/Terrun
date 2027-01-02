import React, { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Button } from './Button';
import { Icon } from './Icon';

export type BottomSheetProps = {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  /** Text button on the right of the title. Without it there is a close button. */
  headerAction?: { label: string; onPress: () => void; testID?: string };
  /** The content is a `FlatList` that scrolls by itself. */
  hasOwnList?: boolean;
  children: React.ReactNode;
  testID?: string;
};

/** Sheet from the bottom for one short task. The back button and a tap outside close it. */
export function BottomSheet({
  isOpen,
  title,
  onClose,
  headerAction,
  hasOwnList = false,
  children,
  testID,
}: BottomSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, insets.bottom), [colors, insets.bottom]);

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={styles.scrim}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          testID={testID ? `${testID}-scrim` : undefined}
        />
        <View style={styles.sheet} accessibilityViewIsModal testID={testID}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            {headerAction ? (
              <Pressable
                onPress={headerAction.onPress}
                accessibilityRole="button"
                accessibilityLabel={headerAction.label}
                style={styles.headerAction}
                testID={headerAction.testID}
              >
                <Text style={styles.headerActionLabel}>{headerAction.label}</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                style={styles.close}
                testID={testID ? `${testID}-close` : undefined}
              >
                <Icon name="x" />
              </Pressable>
            )}
          </View>
          {hasOwnList ? (
            <View style={[styles.bodyContent, styles.bodyWithList]}>{children}</View>
          ) : (
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export type ConfirmSheetProps = {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
  loading?: boolean;
  /** Prefix for `-confirm` and `-cancel`. */
  testID: string;
  children?: React.ReactNode;
};

/** Question before something that cannot be undone. */
export function ConfirmSheet({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  isDestructive = false,
  loading = false,
  testID,
  children,
}: ConfirmSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, 0), [colors]);
  return (
    <BottomSheet isOpen={isOpen} title={title} onClose={onCancel} testID={testID}>
      <Text style={styles.message}>{message}</Text>
      {children}
      <Button
        label={confirmLabel}
        variant={isDestructive ? 'danger' : 'primary'}
        onPress={onConfirm}
        loading={loading}
        fullWidth
        testID={`${testID}-confirm`}
      />
      <Button
        label={cancelLabel}
        variant="ghost"
        tone="neutral"
        onPress={onCancel}
        disabled={loading}
        fullWidth
        testID={`${testID}-cancel`}
      />
    </BottomSheet>
  );
}

function createStyles(colors: ColorPalette, bottomInset: number) {
  return StyleSheet.create({
    container: { flex: 1, justifyContent: 'flex-end' },
    scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
    sheet: {
      maxHeight: '88%',
      backgroundColor: colors.background.surface,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      paddingTop: spacing.sm,
      paddingBottom: bottomInset,
    },
    handle: {
      alignSelf: 'center',
      width: 38,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.border.strong,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xs,
      gap: spacing.md,
    },
    title: { ...typography.scale.titleLg, color: colors.text.primary, flex: 1 },
    close: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      marginRight: -spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerAction: { minHeight: layout.minTouchTargetSize, justifyContent: 'center' },
    headerActionLabel: {
      ...typography.scale.body,
      ...typography.font.bold,
      color: colors.text.primary,
    },
    body: { flexGrow: 0 },
    bodyContent: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xl,
      gap: spacing.md,
    },
    bodyWithList: { flexShrink: 1, paddingBottom: 0 },
    message: { ...typography.scale.bodyLg, color: colors.text.secondary },
  });
}
