import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import {
  icon,
  layout,
  opacity,
  radius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
} from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  /** Visible label, already translated. Also the field's accessibility label. */
  label: string;
  icon?: IconName;
  /** Button inside the field, for example to show the password. */
  action?: { icon: IconName; label: string; onPress: () => void; testID?: string };
  /** Help text under the field. Hidden while there is an error. */
  helperText?: string;
  /** Error message, already translated. Shown in text with an icon, never only as a color. */
  errorText?: string;
};

const SMALL_ICON = 20;
const MESSAGE_ICON = 15;
const MULTILINE_HEIGHT = 84;

export function TextField({
  label,
  icon: iconName,
  action,
  helperText,
  errorText,
  onFocus,
  onBlur,
  editable = true,
  multiline,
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

      <View
        style={[
          styles.box,
          multiline && styles.boxMultiline,
          focused && styles.boxFocused,
          hasError && styles.boxError,
          !editable && styles.boxDisabled,
        ]}
        testID={testID ? `${testID}-box` : undefined}
      >
        {iconName ? <Icon name={iconName} size={SMALL_ICON} color={colors.text.secondary} /> : null}
        <TextInput
          {...inputProps}
          multiline={multiline}
          testID={testID}
          editable={editable}
          accessibilityLabel={label}
          accessibilityHint={message}
          accessibilityState={{ disabled: !editable }}
          placeholderTextColor={colors.text.secondary}
          selectionColor={colors.brand.primary}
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
            multiline && styles.inputMultiline,
            !editable && styles.inputDisabled,
          ]}
        />
        {action ? (
          <Pressable
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            style={styles.action}
            testID={action.testID}
          >
            <Icon name={action.icon} size={icon.size - 2} color={colors.text.secondary} />
          </Pressable>
        ) : null}
      </View>

      {message ? (
        <View style={styles.messageRow}>
          {hasError ? <Icon name="alert-circle" size={MESSAGE_ICON} color={colors.danger} /> : null}
          <Text
            style={[styles.message, hasError && styles.errorMessage]}
            accessibilityRole={hasError ? 'alert' : undefined}
            accessibilityLiveRegion={hasError ? 'polite' : 'none'}
            testID={testID ? `${testID}-message` : undefined}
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
    container: { gap: spacing.xs + 2, alignSelf: 'stretch' },
    label: { ...typography.scale.label, color: colors.text.primary },
    box: {
      minHeight: layout.controlHeight,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      paddingHorizontal: spacing.md + 2,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.primary,
    },
    boxMultiline: { minHeight: MULTILINE_HEIGHT, alignItems: 'flex-start' },
    // Focus and error change the border width as well as the color, so they do not rely on color.
    boxFocused: { borderWidth: 2, borderColor: colors.brand.primary },
    boxError: { borderWidth: 2, borderColor: colors.danger },
    boxDisabled: { opacity: opacity.disabled },
    input: {
      ...typography.font.regular,
      fontSize: typography.size.lg,
      flex: 1,
      minHeight: layout.controlHeight - 4,
      paddingVertical: spacing.sm,
      color: colors.text.primary,
    },
    inputMultiline: { minHeight: MULTILINE_HEIGHT - 4, textAlignVertical: 'top' },
    inputDisabled: { color: colors.text.secondary },
    action: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      marginRight: -spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    messageRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    message: { ...typography.scale.note, color: colors.text.secondary, flexShrink: 1 },
    errorMessage: { ...typography.scale.label, color: colors.danger },
  });
}
