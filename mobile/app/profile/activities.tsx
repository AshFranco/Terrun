import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function ActivityHistoryScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Card style={styles.card}>
          <Text style={styles.title}>{t('activityHistory.title')}</Text>
          <Text style={styles.subtitle}>{t('activityHistory.subtitle')}</Text>
          <Button
            label={t('activityHistory.backToProfile')}
            variant="secondary"
            onPress={() => router.replace('/(tabs)/profile')}
            fullWidth
            testID="history-back-button"
          />
        </Card>
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    container: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.xl,
    },
    card: {
      padding: spacing.xl,
      gap: spacing.md,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
  });
}
