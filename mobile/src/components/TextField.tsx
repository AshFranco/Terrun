import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { radius, size, space, textStyles, useTheme, type ColorTokens } from '@/theme';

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

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    container: { gap: space[1], alignSelf: 'stretch' },
    label: { ...textStyles.label, color: colors.text.primary },
    input: {
      ...textStyles.body,
      minHeight: size.touchMin,
      paddingHorizontal: space[3],
      paddingVertical: space[2],
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.bg.surface,
      color: colors.text.primary,
    },
    // Focus and error change the border width as well as the color, so they do not rely on color.
    inputFocused: { borderWidth: 2, borderColor: colors.brand.accent },
    inputError: { borderWidth: 2, borderColor: colors.text.primary },
    inputDisabled: { backgroundColor: colors.bg.raised, color: colors.text.secondary },
    message: { ...textStyles.caption, color: colors.text.secondary },
    errorMessage: { ...textStyles.label, color: colors.text.primary },
  });
}
