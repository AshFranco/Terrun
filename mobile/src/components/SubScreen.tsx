import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Button } from './Button';
import { Card } from './Card';

export type SubScreenProps = {
  /** Already-translated title. */
  title: string;
  subtitle?: string;
  /** Where «Volver» goes when the screen was opened from a link. */
  fallback: Href;
  isLoading?: boolean;
  /** Already-translated message; shown with a retry button in place of the content. */
  errorMessage?: string | null;
  onRetry?: () => void;
  children?: React.ReactNode;
  testID: string;
};

/** Frame of the screens that open from the profile: back, title and the loading and error states. */
export function SubScreen({
  title,
  subtitle,
  fallback,
  isLoading = false,
  errorMessage,
  onRetry,
  children,
  testID,
}: SubScreenProps): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.safeArea} testID={testID}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Button
          label={t('subScreen.back')}
          variant="ghost"
          onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
          testID={`${testID}-back`}
        />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {isLoading ? (
          <View style={styles.loading} testID={`${testID}-loading`}>
            <ActivityIndicator size="large" color={colors.brand.primary} />
            <Text style={styles.subtitle}>{t('subScreen.loading')}</Text>
          </View>
        ) : errorMessage ? (
          <Card style={styles.error} testID={`${testID}-error`}>
            <Text style={styles.subtitle} accessibilityRole="alert">
              {errorMessage}
            </Text>
            {onRetry ? (
              <Button
                label={t('subScreen.retry')}
                onPress={onRetry}
                fullWidth
                testID={`${testID}-retry`}
              />
            ) : null}
          </Card>
        ) : (
          children
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background.primary },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
    title: { ...typography.scale.titleLg, color: colors.text.primary },
    subtitle: { ...typography.scale.body, color: colors.text.secondary },
    loading: { paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.md },
    error: { padding: spacing.lg, gap: spacing.md },
  });
}
