import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiClient, useResendVerificationMutation, useVerifyEmailMutation } from '@/api';
import {
  AuthBanner,
  mapAuthApiError,
  RESEND_COOLDOWN_SECONDS,
  sanitizeVerificationCode,
  validateVerifyEmailForm,
  VERIFICATION_CODE_LENGTH,
  type VerifyEmailFieldErrors,
} from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import { hasCompletedPermissionsOnboarding } from '@/onboarding';
import { useSessionStore } from '@/state';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function VerifyEmailScreen(): React.JSX.Element {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const sessionUser = useSessionStore((state) => state.user);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const verifyMutation = useVerifyEmailMutation();
  const resendMutation = useResendVerificationMutation();

  const [manualEmail, setManualEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<VerifyEmailFieldErrors>({});
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'info' } | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const effectiveEmail = sessionUser?.email ?? manualEmail;

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      setCooldownSeconds((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);

    return () => clearInterval(intervalId);
  }, [cooldownSeconds]);

  const handleConfirm = async () => {
    setBanner(null);
    const validationErrors = validateVerifyEmailForm(effectiveEmail, code);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    try {
      await verifyMutation.mutateAsync({
        email: effectiveEmail.trim(),
        code: code.trim(),
      });
      if (!sessionUser) {
        router.replace('/(auth)/login');
        return;
      }

      const seenPermissions = await hasCompletedPermissionsOnboarding();
      router.replace((seenPermissions ? '/(tabs)/map' : '/onboarding/permissions') as Href);
    } catch (error) {
      const mapped = mapAuthApiError(error);
      setFieldErrors({
        email: mapped.fieldErrors.email,
        code: mapped.fieldErrors.code,
      });
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const handleResend = async () => {
    setBanner(null);
    const trimmedEmail = effectiveEmail.trim();
    if (trimmedEmail.length === 0) {
      setFieldErrors({ email: t('auth.validation.emailRequired') });
      return;
    }

    try {
      await resendMutation.mutateAsync({ email: trimmedEmail });
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setBanner({ message: t('auth.verifyEmail.resendSuccess'), tone: 'info' });
    } catch (error) {
      const mapped = mapAuthApiError(error);
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const handleSignOut = async () => {
    await apiClient.logout();
    router.replace('/(auth)/welcome');
  };

  const busy = verifyMutation.isPending || resendMutation.isPending;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            <Text style={styles.title}>{t('auth.verifyEmail.title')}</Text>
            <Text style={styles.subtitle}>
              {sessionUser?.email
                ? t('auth.verifyEmail.subtitleWithEmail', { email: sessionUser.email })
                : t('auth.verifyEmail.subtitleGeneric')}
            </Text>

            {banner ? (
              <AuthBanner
                message={banner.message}
                tone={banner.tone}
                testID="verify-email-banner"
              />
            ) : null}

            {!sessionUser?.email ? (
              <TextField
                testID="verify-email-address-input"
                label={t('auth.verifyEmail.emailLabel')}
                placeholder={t('auth.verifyEmail.emailPlaceholder')}
                value={manualEmail}
                onChangeText={(value) => {
                  setManualEmail(value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                errorText={fieldErrors.email}
                editable={!busy}
              />
            ) : null}

            <TextField
              testID="verify-email-code-input"
              label={t('auth.verifyEmail.codeLabel')}
              placeholder={t('auth.verifyEmail.codePlaceholder')}
              helperText={t('auth.verifyEmail.codeHelper')}
              value={code}
              onChangeText={(value) => {
                setCode(sanitizeVerificationCode(value));
                if (fieldErrors.code) {
                  setFieldErrors((prev) => ({ ...prev, code: undefined }));
                }
              }}
              keyboardType="number-pad"
              maxLength={VERIFICATION_CODE_LENGTH}
              errorText={fieldErrors.code}
              editable={!busy}
            />

            <View style={styles.actions}>
              <Button
                label={t('auth.verifyEmail.submitButton')}
                onPress={() => void handleConfirm()}
                loading={verifyMutation.isPending}
                disabled={resendMutation.isPending}
                fullWidth
                testID="verify-email-submit-button"
              />
              <Button
                label={
                  cooldownSeconds > 0
                    ? t('auth.verifyEmail.resendCooldown', { seconds: cooldownSeconds })
                    : t('auth.verifyEmail.resendButton')
                }
                variant="secondary"
                onPress={() => void handleResend()}
                loading={resendMutation.isPending}
                disabled={cooldownSeconds > 0 || verifyMutation.isPending}
                fullWidth
                testID="verify-email-resend-button"
              />
              {sessionUser ? (
                <>
                  <Button
                    label={t('auth.verifyEmail.continueLater')}
                    variant="ghost"
                    onPress={() => router.replace('/(tabs)/map')}
                    disabled={busy}
                    fullWidth
                    testID="verify-email-continue-button"
                  />
                  <Button
                    label={t('auth.verifyEmail.signOutAndChange')}
                    variant="ghost"
                    onPress={() => void handleSignOut()}
                    disabled={busy}
                    fullWidth
                    testID="verify-email-signout-button"
                  />
                </>
              ) : null}
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    keyboardView: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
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
    actions: {
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
  });
}
