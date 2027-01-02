import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { layout, opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** Press feedback that does not depend on color: the button shrinks slightly. */
const PRESSED_SCALE = 0.97;

/** `soft` is the neutral filled button; `danger` is only for what cannot be undone. */
export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'danger' | 'ghost';

/**
 * Label color of `ghost`: `accent` (cyan, the default) or `neutral` (`text.primary`), for screens
 * whose only cyan is another button (one cyan per screen, manual p. 16).
 */
export type ButtonTone = 'accent' | 'neutral';

export type ButtonProps = {
  /** Already-translated text: callers pass `t('...')`. */
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  tone?: ButtonTone;
  disabled?: boolean;
  /** Shows a spinner, keeps the label for screen readers and ignores presses. */
  loading?: boolean;
  /** What a screen reader says when the visible label is not enough. Defaults to `label`. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  fullWidth?: boolean;
  /** Mark before the label, e.g. the Google logo. */
  leading?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  tone = 'accent',
  disabled = false,
  loading = false,
  accessibilityLabel,
  accessibilityHint,
  fullWidth = false,
  leading,
  style,
  testID,
}: ButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const inactive = disabled || loading;
  const labelColor = textColor(variant, tone, colors);

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        fullWidth && styles.fullWidth,
        pressed && !inactive && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={labelColor} testID={testID ? `${testID}-spinner` : undefined} />
      ) : (
        <>
          {leading}
          <Text
            style={[styles.label, variant === 'ghost' && styles.ghostLabel, { color: labelColor }]}
            numberOfLines={variant === 'ghost' ? undefined : 1}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function textColor(variant: ButtonVariant, tone: ButtonTone, colors: ColorPalette): string {
  switch (variant) {
    case 'primary':
      return colors.brand.onPrimary;
    case 'danger':
      return colors.onDanger;
    case 'ghost':
      return tone === 'neutral' ? colors.text.primary : colors.brand.primary;
    case 'secondary':
    case 'soft':
      return colors.text.primary;
  }
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    base: {
      minHeight: layout.controlHeight,
      minWidth: layout.minTouchTargetSize,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      borderRadius: radius.card,
      flexDirection: 'row',
      gap: spacing.sm + 2,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'flex-start',
    },
    primary: { backgroundColor: colors.brand.primary },
    secondary: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: colors.border.strong,
    },
    soft: { backgroundColor: colors.background.elevated },
    danger: { backgroundColor: colors.danger },
    ghost: {
      backgroundColor: 'transparent',
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
    },
    fullWidth: { alignSelf: 'stretch' },
    pressed: { transform: [{ scale: PRESSED_SCALE }] },
    disabled: { opacity: opacity.disabled },
    label: { ...typography.scale.button, textAlign: 'center', flexShrink: 1 },
    ghostLabel: { ...typography.scale.titleSm, ...typography.font.medium },
  });
}
