import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

const SMALL_ICON = 20;

export type SelectFieldProps = {
  label: string;
  placeholder: string;
  icon?: IconName;
  value: string | null;
  /** Opens the sheet with the options. */
  onPress: () => void;
  /** `false` leaves more room for the value in a narrow field. */
  hasArrow?: boolean;
  disabled?: boolean;
  testID?: string;
};

/** Looks like a `TextField`, but its value is chosen in a sheet instead of typed. */
export function SelectField({
  label,
  placeholder,
  icon,
  value,
  onPress,
  hasArrow = true,
  disabled = false,
  testID,
}: SelectFieldProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        accessibilityState={{ disabled }}
        style={[styles.box, disabled && styles.boxDisabled]}
        testID={testID}
      >
        {icon ? <Icon name={icon} size={SMALL_ICON} color={colors.text.secondary} /> : null}
        <Text style={[styles.value, value === null && styles.placeholder]} numberOfLines={1}>
          {value ?? placeholder}
        </Text>
        {hasArrow ? (
          <Icon name="chevron-down" size={SMALL_ICON} color={colors.text.secondary} />
        ) : null}
      </Pressable>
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
    boxDisabled: { opacity: opacity.disabled },
    value: {
      ...typography.font.regular,
      fontSize: typography.size.lg,
      color: colors.text.primary,
      flex: 1,
    },
    placeholder: { color: colors.text.secondary },
  });
}
