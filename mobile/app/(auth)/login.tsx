import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLoginMutation } from '@/api';
import {
  AuthBanner,
  EMAIL_MAX_LENGTH,
  GoogleSignInSection,
  isNativeGoogleSignInAvailable,
  mapAuthApiError,
  PASSWORD_MAX_LENGTH,
  PasswordField,
  readGoogleClientConfig,
  resolvePostGoogleSignInRoute,
  sanitizeEmailParam,
  validateLoginForm,
  type LoginFieldErrors,
} from '@/auth';
import {
  Button,
  HeroScreen,
  LinkLine,
  ScreenHeader,
  TextField,
  type HeroDrawing,
} from '@/components';
import { t } from '@/i18n';
import type { AuthResponse } from '@/state';
import { layout, opacity, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const DRAWING: HeroDrawing = {
  height: 300,
  mapOffset: 120,
  origin: [140, 110],
  cells: [
    [0, 0, 'done'],
    [1, 0, 'done'],
    [1, -1, 'done'],
    [2, -1, 'joined'],
    [3, -2, 'next'],
  ],
};

export default function LoginScreen(): React.JSX.Element {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; reset?: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const loginMutation = useLoginMutation();
  const googleConfig = useMemo(() => readGoogleClientConfig(), []);
  const showGoogleSignIn = googleConfig.isConfigured && isNativeGoogleSignInAvailable();

  const [email, setEmail] = useState(() => sanitizeEmailParam(params.email));
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [showResetNotice, setShowResetNotice] = useState(() => params.reset === '1');

  const handleSubmit = async () => {
    setBannerError(null);
    setShowResetNotice(false);
    const validationErrors = validateLoginForm(email, password);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    try {
      const session = await loginMutation.mutateAsync({
        email: email.trim(),
        password,
      });
      router.replace(session.user.isEmailVerified ? '/(tabs)/map' : '/(auth)/verify-email');
    } catch (error) {
      const mapped = mapAuthApiError(error);
      setFieldErrors({
        email: mapped.fieldErrors.email,
        password: mapped.fieldErrors.password,
      });
      setBannerError(mapped.bannerMessage);
    }
  };

  const handleGoogleSignedIn = async (session: AuthResponse, isNewAccount: boolean) => {
    router.replace(await resolvePostGoogleSignInRoute(session, isNewAccount));
  };

  const handleGoForgotPassword = () => {
    const trimmedEmail = email.trim().slice(0, EMAIL_MAX_LENGTH);
    if (trimmedEmail.length > 0) {
      router.push({ pathname: '/(auth)/forgot-password', params: { email: trimmedEmail } });
      return;
    }
    router.push('/(auth)/forgot-password');
  };

  return (
    <HeroScreen
      drawing={DRAWING}
      visibleHeight={160}
      header={
        <ScreenHeader
          onBack={() => router.replace('/(auth)/welcome')}
          backLabel={t('auth.login.backToWelcome')}
          backDisabled={loginMutation.isPending}
          backTestID="login-back-button"
        />
      }
      footer={
        <LinkLine
          question={t('auth.login.noAccountQuestion')}
          action={t('auth.login.noAccountAction')}
          onPress={() => router.replace('/(auth)/register')}
          disabled={loginMutation.isPending}
          testID="login-go-register-button"
        />
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        {t('auth.login.title')}
      </Text>

      <View style={styles.form}>
        {bannerError ? (
          <AuthBanner message={bannerError} tone="error" testID="login-banner-error" />
        ) : showResetNotice ? (
          <AuthBanner
            message={t('auth.login.passwordResetSuccess')}
            tone="success"
            testID="login-banner-info"
          />
        ) : null}

        <TextField
          testID="login-email-input"
          label={t('auth.login.emailLabel')}
          placeholder={t('auth.login.emailPlaceholder')}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
          icon="mail"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={EMAIL_MAX_LENGTH}
          errorText={fieldErrors.email}
          editable={!loginMutation.isPending}
        />

        <PasswordField
          testID="login-password-input"
          label={t('auth.login.passwordLabel')}
          placeholder={t('auth.login.passwordPlaceholder')}
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
          maxLength={PASSWORD_MAX_LENGTH}
          errorText={fieldErrors.password}
          editable={!loginMutation.isPending}
        />
      </View>

      <Pressable
        onPress={handleGoForgotPassword}
        disabled={loginMutation.isPending}
        accessibilityRole="button"
        accessibilityLabel={t('auth.login.forgotPassword')}
        accessibilityState={{ disabled: loginMutation.isPending }}
        style={[styles.forgot, loginMutation.isPending && styles.forgotDisabled]}
        testID="login-forgot-password-button"
      >
        <Text style={styles.forgotText}>{t('auth.login.forgotPassword')}</Text>
      </Pressable>

      <View style={styles.actions}>
        <Button
          label={t('auth.login.submitButton')}
          onPress={() => void handleSubmit()}
          loading={loginMutation.isPending}
          fullWidth
          testID="login-submit-button"
        />
        {showGoogleSignIn ? (
          <GoogleSignInSection
            config={googleConfig}
            disabled={loginMutation.isPending}
            onSignedIn={handleGoogleSignedIn}
            onError={(message) => setBannerError(message)}
            onClearFeedback={() => {
              setBannerError(null);
              setShowResetNotice(false);
            }}
          />
        ) : null}
      </View>
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    title: { ...typography.scale.titleXl, color: colors.text.primary },
    form: { marginTop: spacing.lg, gap: spacing.md + 2 },
    forgot: {
      alignSelf: 'flex-end',
      minHeight: layout.minTouchTargetSize,
      justifyContent: 'center',
    },
    forgotDisabled: { opacity: opacity.disabled },
    forgotText: {
      ...typography.scale.body,
      ...typography.font.medium,
      color: colors.text.primary,
    },
    actions: { gap: spacing.md + 2 },
  });
}
