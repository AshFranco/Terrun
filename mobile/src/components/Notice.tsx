import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export type NoticeProps = {
  icon: IconName;
  title?: string;
  message: string;
  tone?: 'neutral' | 'success' | 'error';
  action?: { label: string; onPress: () => void; disabled?: boolean; testID?: string };
  /** `floating` is a notice over the map. */
  variant?: 'inline' | 'inset' | 'floating';
  /** Announced as soon as it appears: for the answer to something the runner just did. */
  isAlert?: boolean;
  testID?: string;
};

/** Short message with an icon and, at most, one action. */
export function Notice({
  icon,
  title,
  message,
  tone = 'neutral',
  action,
  variant = 'inline',
  isAlert = false,
  testID,
}: NoticeProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const iconColor = { neutral: colors.text.primary, success: colors.success, error: colors.danger };
  return (
    <View
      style={[styles.box, styles[variant]]}
      accessibilityRole={isAlert ? 'alert' : undefined}
      accessibilityLiveRegion={isAlert ? 'polite' : undefined}
      testID={testID}
    >
      <Icon name={icon} size={22} color={iconColor[tone]} />
      <View style={styles.text}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={styles.message}>{message}</Text>
        {action ? (
          <Pressable
            onPress={action.onPress}
            disabled={action.disabled}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            accessibilityState={{ disabled: action.disabled ?? false }}
            style={styles.action}
            testID={action.testID}
          >
            <Text style={styles.actionLabel}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      borderRadius: radius.card,
      paddingHorizontal: spacing.md + 1,
      paddingVertical: spacing.sm + 3,
    },
    inline: { backgroundColor: colors.background.elevated },
    inset: { backgroundColor: colors.background.primary },
    floating: {
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    text: { flex: 1 },
    title: { ...typography.scale.titleSm, color: colors.text.primary },
    message: { ...typography.scale.bodySm, color: colors.text.primary },
    action: {
      minHeight: layout.minTouchTargetSize,
      alignSelf: 'flex-start',
      justifyContent: 'center',
      marginBottom: -spacing.sm,
    },
    actionLabel: {
      ...typography.scale.bodySm,
      ...typography.font.bold,
      color: colors.text.primary,
      textDecorationLine: 'underline',
    },
  });
}
