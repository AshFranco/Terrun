import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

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
import {
  Button,
  CodeField,
  HeroScreen,
  ScreenHeader,
  TextField,
  type HeroDrawing,
} from '@/components';
import { t } from '@/i18n';
import { useBackPress } from '@/navigation';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

const REQUEST_DRAWING: HeroDrawing = {
  height: 288,
  mapOffset: 150,
  origin: [150, 110],
  cells: [
    [0, 0, 'done'],
    [1, 0, 'done'],
    [1, -1, 'done'],
    [2, -1, 'next'],
  ],
};
const RESET_DRAWING: HeroDrawing = {
  height: 240,
  mapOffset: 150,
  origin: [160, 76],
  cells: [
    [0, 0, 'done'],
    [1, -1, 'done'],
    [1, 0, 'next'],
  ],
};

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
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ResetPasswordFieldErrors>({});
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'success' } | null>(null);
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
      if (step === 'reset') {
        setBanner({ message: t('auth.forgotPassword.codeSentInfo'), tone: 'success' });
      }
      setIsCodeSent(true);
      setStep('reset');
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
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
      // The email is only in the first step.
      if (mapped.fieldErrors.email) {
        setStep('request');
      }
    }
  };

  const handleHaveCode = () => {
    setBanner(null);
    const validationErrors = validateForgotPasswordForm(email);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length === 0) {
      setStep('reset');
    }
  };

  const busy = forgotMutation.isPending || resetMutation.isPending;

  const goToRequest = useCallback(() => {
    if (!busy) {
      setBanner(null);
      setFieldErrors({});
      setStep('request');
    }
  }, [busy]);
  useBackPress(step === 'reset' ? goToRequest : null);

  const bannerNotice = banner ? (
    <AuthBanner message={banner.message} tone={banner.tone} testID="forgot-password-banner" />
  ) : null;

  if (step === 'request') {
    return (
      <HeroScreen
        key="request"
        drawing={REQUEST_DRAWING}
        visibleHeight={160}
        header={
          <ScreenHeader
            onBack={() => router.replace('/(auth)/login')}
            backLabel={t('auth.forgotPassword.backToLogin')}
            backDisabled={busy}
            backTestID="forgot-password-back-button"
          />
        }
      >
        <Text style={styles.title} accessibilityRole="header">
          {t('auth.forgotPassword.title')}
        </Text>
        <Text style={styles.subtitle}>{t('auth.forgotPassword.requestSubtitle')}</Text>

        <View style={styles.form}>
          {bannerNotice}
          <TextField
            testID="forgot-password-email-input"
            label={t('auth.forgotPassword.emailLabel')}
            placeholder={t('auth.forgotPassword.emailPlaceholder')}
            icon="mail"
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
        </View>

        <View style={styles.actions}>
          <Button
            label={
              cooldownSeconds > 0
                ? t('auth.forgotPassword.resendCooldown', { seconds: cooldownSeconds })
                : t('auth.forgotPassword.sendCodeButton')
            }
            onPress={() => void handleRequestCode()}
            loading={forgotMutation.isPending}
            disabled={cooldownSeconds > 0}
            fullWidth
            testID="forgot-password-send-button"
          />
          <Button
            label={t('auth.forgotPassword.alreadyHaveCode')}
            variant="ghost"
            tone="neutral"
            onPress={handleHaveCode}
            disabled={busy}
            fullWidth
            testID="forgot-password-have-code-button"
          />
        </View>
      </HeroScreen>
    );
  }

  return (
    <HeroScreen
      key="reset"
      drawing={RESET_DRAWING}
      visibleHeight={112}
      header={
        <ScreenHeader
          onBack={goToRequest}
          backDisabled={busy}
          backTestID="forgot-password-back-button"
        />
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        {t('auth.forgotPassword.resetTitle')}
      </Text>
      <Text style={styles.subtitle}>
        {isCodeSent
          ? t('auth.forgotPassword.codeSentInfo')
          : t('auth.forgotPassword.resetSubtitle')}
      </Text>

      <View style={styles.form}>
        {bannerNotice}
        <CodeField
          testID="forgot-password-code-input"
          label={t('auth.forgotPassword.codeLabel')}
          helperText={t('auth.forgotPassword.codeHelper')}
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
      </View>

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
          variant="ghost"
          tone="neutral"
          onPress={() => void handleRequestCode()}
          loading={forgotMutation.isPending}
          disabled={cooldownSeconds > 0 || resetMutation.isPending}
          fullWidth
          testID="forgot-password-send-button"
        />
      </View>
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    title: { ...typography.scale.titleXl, color: colors.text.primary },
    subtitle: { ...typography.scale.body, color: colors.text.secondary, marginTop: spacing.sm },
    form: { marginTop: spacing.xl - 2, gap: spacing.lg + 2 },
    actions: { marginTop: spacing.xl, gap: spacing.xs },
  });
}
