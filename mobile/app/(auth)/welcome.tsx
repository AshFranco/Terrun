import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, uppercaseTracking, useTheme, type ColorPalette } from '@/theme';

export default function WelcomeScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleRegisterPress = () => {
    router.push('/(auth)/register');
  };

  const handleLoginPress = () => {
    router.push('/(auth)/login');
  };

  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Text style={styles.badge}>{t('auth.welcome.badge')}</Text>
        <Text style={styles.brand}>{t('app.name')}</Text>
        <Text style={styles.title}>{t('auth.welcome.title')}</Text>
        <Text style={styles.subtitle}>{t('auth.welcome.subtitle')}</Text>
        <View style={styles.actions}>
          <Button
            label={t('auth.welcome.registerButton')}
            onPress={handleRegisterPress}
            fullWidth
            testID="welcome-register-button"
          />
          <Button
            label={t('auth.welcome.loginButton')}
            variant="secondary"
            onPress={handleLoginPress}
            fullWidth
            testID="welcome-login-button"
          />
        </View>
      </Card>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background.primary,
      justifyContent: 'center',
      padding: spacing.xl,
    },
    card: {
      padding: spacing.xxl,
      gap: spacing.md,
    },
    badge: {
      ...typography.scale.label,
      color: colors.brand.primary,
      letterSpacing: uppercaseTracking(typography.scale.label.fontSize),
      textTransform: 'uppercase',
    },
    brand: {
      ...typography.scale.display,
      color: colors.text.primary,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    actions: {
      marginTop: spacing.md,
      gap: spacing.sm,
    },
  });
}
