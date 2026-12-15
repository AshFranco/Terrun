import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { layout, opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  /** Visible label, already translated. Also the field's accessibility label. */
  label: string;
  /** Help text under the field. Hidden while there is an error. */
  helperText?: string;
  /** Error message, already translated. Shown in text, never only as a color. */
  errorText?: string;
};

export function TextField({
  label,
  helperText,
  errorText,
  onFocus,
  onBlur,
  editable = true,
  testID,
  ...inputProps
}: TextFieldProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(errorText);
  const message = hasError ? errorText : helperText;

  return (
    <View style={styles.container}>
      <Text style={styles.label} nativeID={testID ? `${testID}-label` : undefined}>
        {label}
      </Text>
      <TextInput
        {...inputProps}
        testID={testID}
        editable={editable}
        accessibilityLabel={label}
        accessibilityHint={message}
        accessibilityState={{ disabled: !editable }}
        placeholderTextColor={colors.text.secondary}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          focused && styles.inputFocused,
          hasError && styles.inputError,
          !editable && styles.inputDisabled,
        ]}
      />
      {message ? (
        <Text
          style={[styles.message, hasError && styles.errorMessage]}
          accessibilityRole={hasError ? 'alert' : undefined}
          accessibilityLiveRegion={hasError ? 'polite' : 'none'}
          testID={testID ? `${testID}-message` : undefined}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: { gap: spacing.xs, alignSelf: 'stretch' },
    label: { ...typography.scale.label, color: colors.text.primary },
    input: {
      ...typography.scale.body,
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
      color: colors.text.primary,
    },
    // Focus and error change the border width as well as the color, so they do not rely on color.
    inputFocused: { borderWidth: 2, borderColor: colors.brand.primary },
    inputError: { borderWidth: 2, borderColor: colors.text.primary },
    // Not `elevated`: the strong border only reaches 3:1 on primary and surface.
    inputDisabled: { opacity: opacity.disabled, color: colors.text.secondary },
    message: { ...typography.scale.caption, color: colors.text.secondary },
    errorMessage: { ...typography.scale.label, color: colors.text.primary },
  });
}
