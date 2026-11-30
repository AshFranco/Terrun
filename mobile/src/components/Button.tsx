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

import { opacity, radius, size, space, textStyles, useTheme, type ColorTokens } from '@/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export type ButtonProps = {
  /** Already-translated text: callers pass `t('...')`. */
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Shows a spinner, keeps the label for screen readers and ignores presses. */
  loading?: boolean;
  accessibilityHint?: string;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityHint,
  fullWidth = false,
  style,
  testID,
}: ButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const inactive = disabled || loading;
  const labelColor = variant === 'primary' ? colors.brand.onAccent : variantText(variant, colors);

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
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
        <Text style={[styles.label, { color: labelColor }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function variantText(variant: Exclude<ButtonVariant, 'primary'>, colors: ColorTokens): string {
  return variant === 'secondary' ? colors.text.primary : colors.brand.accent;
}

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    base: {
      minHeight: size.touchMin,
      minWidth: size.touchMin,
      paddingHorizontal: space[5],
      paddingVertical: space[3],
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'flex-start',
    },
    primary: { backgroundColor: colors.brand.accent },
    secondary: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: colors.border.strong,
    },
    ghost: { backgroundColor: 'transparent', paddingHorizontal: space[3] },
    fullWidth: { alignSelf: 'stretch' },
    pressed: { opacity: opacity.pressed },
    disabled: { opacity: opacity.disabled },
    label: { ...textStyles.titleMd },
  });
}
