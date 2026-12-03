import React, { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type LegalConsentCheckboxProps = {
  checked: boolean;
  onToggle: () => void;
  label: string;
  openLinkLabel: string;
  documentUrl: string;
  disabled?: boolean;
  testID?: string;
};

export function LegalConsentCheckbox({
  checked,
  onToggle,
  label,
  openLinkLabel,
  documentUrl,
  disabled = false,
  testID,
}: LegalConsentCheckboxProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleOpenDocument = () => {
    void Linking.openURL(documentUrl);
  };

  return (
    <View style={styles.wrapper}>
      <Pressable
        testID={testID}
        onPress={onToggle}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked, disabled }}
        style={[styles.checkboxRow, disabled && styles.disabled]}
      >
        <View style={[styles.box, checked && styles.boxChecked]}>
          {checked ? <Text style={styles.checkMark}>✓</Text> : null}
        </View>
        <Text style={styles.label}>{label}</Text>
      </Pressable>
      <Pressable
        testID={testID ? `${testID}-link` : undefined}
        onPress={handleOpenDocument}
        accessibilityRole="link"
        accessibilityLabel={openLinkLabel}
        style={styles.linkButton}
      >
        <Text style={styles.linkText}>{openLinkLabel}</Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    wrapper: {
      gap: spacing.xs,
    },
    checkboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: layout.minTouchTargetSize,
      paddingVertical: spacing.xs,
    },
    box: {
      width: 24,
      height: 24,
      borderRadius: radius.sm,
      borderWidth: 2,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxChecked: {
      borderColor: colors.brand.primary,
      backgroundColor: colors.brand.primary,
    },
    checkMark: {
      ...typography.scale.label,
      color: colors.brand.onPrimary,
      fontWeight: typography.weight.bold,
    },
    label: {
      ...typography.scale.body,
      color: colors.text.primary,
      flex: 1,
    },
    linkButton: {
      alignSelf: 'flex-start',
      minHeight: layout.minTouchTargetSize,
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
      marginLeft: 24 + spacing.md,
    },
    linkText: {
      ...typography.scale.label,
      color: colors.brand.primary,
      textDecorationLine: 'underline',
    },
    disabled: {
      opacity: opacity.disabled,
    },
  });
}
