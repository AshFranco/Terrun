import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useForgotPasswordMutation, useResetPasswordMutation } from '@/api';
import {
  AuthBanner,
  EMAIL_MAX_LENGTH,
  mapAuthApiError,
  PASSWORD_MAX_LENGTH,
  PasswordField,
  RESEND_COOLDOWN_SECONDS,
  sanitizeEmailParam,
  sanitizeVerificationCode,
  validateForgotPasswordForm,
  validateResetPasswordForm,
  VERIFICATION_CODE_LENGTH,
  type ResetPasswordFieldErrors,
} from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function ForgotPasswordScreen(): React.JSX.Element {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const forgotMutation = useForgotPasswordMutation();
  const resetMutation = useResetPasswordMutation();

  const [email, setEmail] = useState(() => sanitizeEmailParam(params.email));
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [hasRequestedCode, setHasRequestedCode] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ResetPasswordFieldErrors>({});
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'info' } | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      setCooldownSeconds((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);

    return () => clearInterval(intervalId);
  }, [cooldownSeconds]);

  const handleRequestCode = async () => {
    setBanner(null);
    const validationErrors = validateForgotPasswordForm(email);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    try {
      await forgotMutation.mutateAsync({ email: email.trim() });
      setHasRequestedCode(true);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setBanner({ message: t('auth.forgotPassword.codeSentInfo'), tone: 'info' });
    } catch (error) {
      const mapped = mapAuthApiError(error);
      setFieldErrors({ email: mapped.fieldErrors.email });
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const handleResetPassword = async () => {
    setBanner(null);
    const validationErrors = validateResetPasswordForm({
      email,
      code,
      newPassword,
      confirmPassword,
    });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const normalizedEmail = email.trim().slice(0, EMAIL_MAX_LENGTH);

    try {
      await resetMutation.mutateAsync({
        email: normalizedEmail,
        code: code.trim(),
        newPassword,
      });
      setCode('');
      setNewPassword('');
      setConfirmPassword('');
      router.replace({
        pathname: '/(auth)/login',
        params: { email: normalizedEmail, reset: '1' },
      });
    } catch (error) {
      const mapped = mapAuthApiError(error);
      setFieldErrors({
        email: mapped.fieldErrors.email,
        code: mapped.fieldErrors.code,
        newPassword: mapped.fieldErrors.newPassword ?? mapped.fieldErrors.password,
      });
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const busy = forgotMutation.isPending || resetMutation.isPending;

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
            <Text style={styles.title}>{t('auth.forgotPassword.title')}</Text>
            <Text style={styles.subtitle}>
              {hasRequestedCode
                ? t('auth.forgotPassword.resetSubtitle')
                : t('auth.forgotPassword.requestSubtitle')}
            </Text>

            {banner ? (
              <AuthBanner
                message={banner.message}
                tone={banner.tone}
                testID="forgot-password-banner"
              />
            ) : null}

            <TextField
              testID="forgot-password-email-input"
              label={t('auth.forgotPassword.emailLabel')}
              placeholder={t('auth.forgotPassword.emailPlaceholder')}
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={EMAIL_MAX_LENGTH}
              errorText={fieldErrors.email}
              editable={!busy}
            />

            {hasRequestedCode ? (
              <>
                <TextField
                  testID="forgot-password-code-input"
                  label={t('auth.forgotPassword.codeLabel')}
                  placeholder={t('auth.forgotPassword.codePlaceholder')}
                  helperText={t('auth.forgotPassword.codeHelper')}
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

                <PasswordField
                  testID="forgot-password-new-password-input"
                  label={t('auth.forgotPassword.newPasswordLabel')}
                  placeholder={t('auth.forgotPassword.newPasswordPlaceholder')}
                  helperText={t('auth.forgotPassword.newPasswordHelper')}
                  value={newPassword}
                  onChangeText={(value) => {
                    setNewPassword(value);
                    if (fieldErrors.newPassword) {
                      setFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                    }
                  }}
                  maxLength={PASSWORD_MAX_LENGTH}
                  errorText={fieldErrors.newPassword}
                  editable={!busy}
                />

                <PasswordField
                  testID="forgot-password-confirm-password-input"
                  label={t('auth.forgotPassword.confirmPasswordLabel')}
                  placeholder={t('auth.forgotPassword.confirmPasswordPlaceholder')}
                  value={confirmPassword}
                  onChangeText={(value) => {
                    setConfirmPassword(value);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                    }
                  }}
                  maxLength={PASSWORD_MAX_LENGTH}
                  errorText={fieldErrors.confirmPassword}
                  editable={!busy}
                />

                <View style={styles.actions}>
                  <Button
                    label={t('auth.forgotPassword.resetSubmitButton')}
                    onPress={() => void handleResetPassword()}
                    loading={resetMutation.isPending}
                    disabled={forgotMutation.isPending}
                    fullWidth
                    testID="forgot-password-reset-button"
                  />
                  <Button
                    label={
                      cooldownSeconds > 0
                        ? t('auth.forgotPassword.resendCooldown', { seconds: cooldownSeconds })
                        : t('auth.forgotPassword.resendCodeButton')
                    }
                    variant="secondary"
                    onPress={() => void handleRequestCode()}
                    loading={forgotMutation.isPending}
                    disabled={cooldownSeconds > 0 || resetMutation.isPending}
                    fullWidth
                    testID="forgot-password-send-button"
                  />
                  <Button
                    label={t('auth.forgotPassword.backToLogin')}
                    variant="ghost"
                    onPress={() => router.replace('/(auth)/login')}
                    disabled={busy}
                    fullWidth
                    testID="forgot-password-back-button"
                  />
                </View>
              </>
            ) : (
              <View style={styles.actions}>
                <Button
                  label={t('auth.forgotPassword.sendCodeButton')}
                  onPress={() => void handleRequestCode()}
                  loading={forgotMutation.isPending}
                  disabled={cooldownSeconds > 0}
                  fullWidth
                  testID="forgot-password-send-button"
                />
                <Button
                  label={t('auth.forgotPassword.alreadyHaveCode')}
                  variant="secondary"
                  onPress={() => {
                    setBanner(null);
                    setHasRequestedCode(true);
                  }}
                  disabled={busy}
                  fullWidth
                  testID="forgot-password-have-code-button"
                />
                <Button
                  label={t('auth.forgotPassword.backToLogin')}
                  variant="ghost"
                  onPress={() => router.replace('/(auth)/login')}
                  disabled={busy}
                  fullWidth
                  testID="forgot-password-back-button"
                />
              </View>
            )}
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
