import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';

export type CodeFieldProps = Omit<
  TextInputProps,
  'style' | 'maxLength' | 'keyboardType' | 'value' | 'onChangeText'
> & {
  label: string;
  /** The title of the screen already says it: only screen readers get the label. */
  isLabelHidden?: boolean;
  length: number;
  value: string;
  onChangeText: (value: string) => void;
  helperText?: string;
  errorText?: string;
};

const BOX_HEIGHT = 60;

/** Numeric code, one box per digit. It is one field, so pasting and autofill work. */
export function CodeField({
  label,
  isLabelHidden = false,
  length,
  value,
  onChangeText,
  helperText,
  errorText,
  editable = true,
  testID,
  ...inputProps
}: CodeFieldProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const inputRef = useRef<TextInput>(null);
  const [isFocused, setIsFocused] = useState(false);
  const hasError = Boolean(errorText);
  const message = errorText ?? helperText;
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <View style={styles.container}>
      {isLabelHidden ? null : <Text style={styles.label}>{label}</Text>}
      <View style={!editable && styles.disabled}>
        <View
          style={styles.boxes}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        >
          {Array.from({ length }, (_, index) => (
            <View
              key={index}
              style={[
                styles.box,
                isFocused && index === activeIndex && styles.boxFocused,
                hasError && styles.boxError,
              ]}
            >
              <Text style={styles.digit}>{value[index] ?? ''}</Text>
            </View>
          ))}
        </View>
        {/* Almost transparent and not hidden: screen readers skip a field with opacity 0, and
            Android draws the text in black with a transparent color. */}
        <TextInput
          {...inputProps}
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          maxLength={length}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          editable={editable}
          caretHidden
          accessibilityLabel={label}
          accessibilityHint={message}
          accessibilityState={{ disabled: !editable }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={styles.input}
          testID={testID}
        />
      </View>
      {message ? (
        <View style={styles.messageRow}>
          {hasError ? <Icon name="alert-circle" size={15} color={colors.danger} /> : null}
          <Text
            style={[styles.message, hasError && styles.errorMessage]}
            accessibilityRole={hasError ? 'alert' : undefined}
            accessibilityLiveRegion={hasError ? 'polite' : 'none'}
          >
            {message}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: { gap: spacing.sm, alignSelf: 'stretch' },
    label: { ...typography.scale.label, color: colors.text.primary },
    boxes: { flexDirection: 'row', gap: spacing.sm },
    box: {
      flex: 1,
      height: BOX_HEIGHT,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxFocused: { borderWidth: 2, borderColor: colors.brand.primary },
    boxError: { borderWidth: 2, borderColor: colors.danger },
    digit: { ...typography.scale.titleXl, color: colors.text.primary },
    input: {
      ...StyleSheet.absoluteFillObject,
      opacity: opacity.touchOnly,
    },
    disabled: { opacity: opacity.disabled },
    messageRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    message: { ...typography.scale.bodySm, color: colors.text.secondary, flexShrink: 1 },
    errorMessage: { ...typography.scale.label, color: colors.danger },
  });
}
