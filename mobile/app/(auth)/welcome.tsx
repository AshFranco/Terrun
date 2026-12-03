import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCurrentLegalDocumentsQuery } from '@/api';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import {
  layout,
  spacing,
  typography,
  uppercaseTracking,
  useTheme,
  type ColorPalette,
} from '@/theme';

export default function WelcomeScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { data: legalDocuments } = useCurrentLegalDocumentsQuery();

  const termsDoc = legalDocuments?.find((doc) => doc.type === 'terms');
  const privacyDoc = legalDocuments?.find((doc) => doc.type === 'privacy');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <Text style={styles.badge}>{t('auth.welcome.badge')}</Text>
          <Text style={styles.brand}>{t('app.name')}</Text>
          <Text style={styles.title}>{t('auth.welcome.title')}</Text>
          <Text style={styles.subtitle}>{t('auth.welcome.subtitle')}</Text>

          <View style={styles.actions}>
            <Button
              label={t('auth.welcome.registerButton')}
              onPress={() => router.push('/(auth)/register')}
              fullWidth
              testID="welcome-register-button"
            />
            <Button
              label={t('auth.welcome.loginButton')}
              variant="secondary"
              onPress={() => router.push('/(auth)/login')}
              fullWidth
              testID="welcome-login-button"
            />
          </View>
        </Card>

        {termsDoc && privacyDoc ? (
          <View style={styles.legalFooter} testID="welcome-legal-footer">
            <Text style={styles.legalCaption}>{t('auth.welcome.legalNotice')}</Text>
            <View style={styles.legalLinksRow}>
              <Pressable
                testID="welcome-terms-link"
                onPress={() => void Linking.openURL(termsDoc.url)}
                accessibilityRole="link"
                accessibilityLabel={t('auth.welcome.termsLink', { version: termsDoc.version })}
                style={styles.legalLinkButton}
              >
                <Text style={styles.legalLinkText}>
                  {t('auth.welcome.termsLink', { version: termsDoc.version })}
                </Text>
              </Pressable>
              <Pressable
                testID="welcome-privacy-link"
                onPress={() => void Linking.openURL(privacyDoc.url)}
                accessibilityRole="link"
                accessibilityLabel={t('auth.welcome.privacyLink', { version: privacyDoc.version })}
                style={styles.legalLinkButton}
              >
                <Text style={styles.legalLinkText}>
                  {t('auth.welcome.privacyLink', { version: privacyDoc.version })}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.lg,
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
    legalFooter: {
      alignItems: 'center',
      gap: spacing.xs,
    },
    legalCaption: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    legalLinksRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.md,
    },
    legalLinkButton: {
      minHeight: layout.minTouchTargetSize,
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
    },
    legalLinkText: {
      ...typography.scale.label,
      color: colors.brand.primary,
      textDecorationLine: 'underline',
    },
  });
}
