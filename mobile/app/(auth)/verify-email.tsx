import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
import { Button, CodeField, HeroScreen, TextField, type HeroDrawing } from '@/components';
import { t } from '@/i18n';
import { hasCompletedPermissionsOnboarding } from '@/onboarding';
import { useSessionStore } from '@/state';
import { layout, opacity, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const DRAWING: HeroDrawing = {
  height: 330,
  mapOffset: 110,
  origin: [150, 120],
  cells: [
    [0, 0, 'done'],
    [1, 0, 'done'],
    [1, -1, 'done'],
    [0, 1, 'done'],
    [2, -1, 'next'],
  ],
};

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
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'success' } | null>(null);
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
      setBanner({ message: t('auth.verifyEmail.resendSuccess'), tone: 'success' });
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
    <HeroScreen
      drawing={DRAWING}
      visibleHeight={226}
      footer={
        sessionUser ? (
          <View style={styles.footerRow}>
            <Pressable
              onPress={() => void handleSignOut()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('auth.verifyEmail.signOutAndChange')}
              accessibilityState={{ disabled: busy }}
              style={[styles.footerLink, busy && styles.disabled]}
              testID="verify-email-signout-button"
            >
              <Text style={styles.footerText}>{t('auth.verifyEmail.signOutAndChange')}</Text>
            </Pressable>
            <Pressable
              onPress={() => router.replace('/(tabs)/map')}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('auth.verifyEmail.continueLater')}
              accessibilityState={{ disabled: busy }}
              style={[styles.footerLink, busy && styles.disabled]}
              testID="verify-email-continue-button"
            >
              <Text style={styles.footerText}>{t('auth.verifyEmail.continueLater')}</Text>
            </Pressable>
          </View>
        ) : null
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        {t('auth.verifyEmail.title')}
      </Text>
      <Text style={styles.subtitle}>
        {sessionUser?.email
          ? t('auth.verifyEmail.subtitleWithEmail')
          : t('auth.verifyEmail.subtitleGeneric')}
      </Text>
      {sessionUser?.email ? <Text style={styles.email}>{sessionUser.email}</Text> : null}

      <View style={styles.form}>
        {banner ? (
          <AuthBanner message={banner.message} tone={banner.tone} testID="verify-email-banner" />
        ) : null}

        {!sessionUser?.email ? (
          <TextField
            testID="verify-email-address-input"
            label={t('auth.verifyEmail.emailLabel')}
            placeholder={t('auth.verifyEmail.emailPlaceholder')}
            icon="mail"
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

        <CodeField
          testID="verify-email-code-input"
          label={t('auth.verifyEmail.codeLabel')}
          isLabelHidden
          helperText={t('auth.verifyEmail.codeHelper')}
          length={VERIFICATION_CODE_LENGTH}
          value={code}
          onChangeText={(value) => {
            setCode(sanitizeVerificationCode(value));
            if (fieldErrors.code) {
              setFieldErrors((prev) => ({ ...prev, code: undefined }));
            }
          }}
          errorText={fieldErrors.code}
          editable={!busy}
        />
      </View>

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
          variant="ghost"
          tone="neutral"
          onPress={() => void handleResend()}
          loading={resendMutation.isPending}
          disabled={cooldownSeconds > 0 || verifyMutation.isPending}
          fullWidth
          testID="verify-email-resend-button"
        />
      </View>
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    title: { ...typography.scale.titleXl, color: colors.text.primary },
    subtitle: { ...typography.scale.body, color: colors.text.secondary, marginTop: spacing.sm },
    email: { ...typography.scale.body, ...typography.font.bold, color: colors.text.primary },
    form: { marginTop: spacing.xl - 2, gap: spacing.lg },
    actions: { marginTop: spacing.xl - 4, gap: spacing.xs },
    footerRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
    footerLink: { minHeight: layout.minTouchTargetSize, justifyContent: 'center' },
    footerText: {
      ...typography.scale.body,
      ...typography.font.medium,
      color: colors.text.primary,
    },
    disabled: { opacity: opacity.disabled },
  });
}
