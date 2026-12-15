import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TextField, type TextFieldProps } from '@/components';
import { t } from '@/i18n';
import { layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type PasswordFieldProps = Omit<TextFieldProps, 'secureTextEntry'>;

export function PasswordField({ testID, ...props }: PasswordFieldProps): React.JSX.Element {
  const [visible, setVisible] = useState(false);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <TextField
        {...props}
        testID={testID}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Pressable
        testID={testID ? `${testID}-toggle` : undefined}
        onPress={() => setVisible((prev) => !prev)}
        accessibilityRole="button"
        accessibilityLabel={
          visible
            ? t('auth.passwordVisibility.hideAccessibility')
            : t('auth.passwordVisibility.showAccessibility')
        }
        style={styles.toggleButton}
      >
        <Text style={styles.toggleText}>
          {visible ? t('auth.passwordVisibility.hide') : t('auth.passwordVisibility.show')}
        </Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      gap: spacing.xs,
    },
    toggleButton: {
      alignSelf: 'flex-end',
      minHeight: layout.minTouchTargetSize,
      minWidth: layout.minTouchTargetSize,
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    toggleText: {
      ...typography.scale.label,
      color: colors.brand.primary,
    },
  });
}
