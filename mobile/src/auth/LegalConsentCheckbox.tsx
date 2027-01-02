import React, { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components';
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

const BOX_SIZE = 24;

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
    <View>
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
          {checked ? (
            <Icon name="check" size={16} strokeWidth={3} color={colors.brand.onPrimary} />
          ) : null}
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
    checkboxRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      minHeight: layout.minTouchTargetSize,
      paddingTop: spacing.xs,
    },
    box: {
      width: BOX_SIZE,
      height: BOX_SIZE,
      borderRadius: radius.sm,
      borderWidth: 1.5,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxChecked: {
      borderColor: colors.brand.primary,
      backgroundColor: colors.brand.primary,
    },
    label: { ...typography.scale.bodySm, color: colors.text.primary, flex: 1 },
    linkButton: {
      alignSelf: 'flex-start',
      minHeight: layout.minTouchTargetSize,
      justifyContent: 'center',
      marginLeft: BOX_SIZE + spacing.md,
      marginTop: -spacing.sm,
    },
    linkText: {
      ...typography.scale.label,
      color: colors.text.primary,
      textDecorationLine: 'underline',
    },
    disabled: { opacity: opacity.disabled },
  });
}
