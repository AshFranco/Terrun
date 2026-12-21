import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLoginMutation } from '@/api';
import {
  AuthBanner,
  EMAIL_MAX_LENGTH,
  GoogleSignInSection,
  hasCompletedPermissionsOnboarding,
  isNativeGoogleSignInAvailable,
  mapAuthApiError,
  PASSWORD_MAX_LENGTH,
  PasswordField,
  readGoogleClientConfig,
  sanitizeEmailParam,
  validateLoginForm,
  type LoginFieldErrors,
} from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import type { AuthResponse } from '@/state';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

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

  const handleGoogleSignedIn = async (session: AuthResponse) => {
    if (!session.user.isEmailVerified) {
      router.replace('/(auth)/verify-email');
      return;
    }

    const seenPermissions = await hasCompletedPermissionsOnboarding();
    router.replace((seenPermissions ? '/(tabs)/map' : '/onboarding/permissions') as Href);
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
            <Text style={styles.title}>{t('auth.login.title')}</Text>
            <Text style={styles.subtitle}>{t('auth.login.subtitle')}</Text>

            {bannerError ? (
              <AuthBanner message={bannerError} tone="error" testID="login-banner-error" />
            ) : showResetNotice ? (
              <AuthBanner
                message={t('auth.login.passwordResetSuccess')}
                tone="info"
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
              <Button
                label={t('auth.login.forgotPassword')}
                variant="ghost"
                onPress={handleGoForgotPassword}
                disabled={loginMutation.isPending}
                fullWidth
                testID="login-forgot-password-button"
              />
              <Button
                label={t('auth.login.noAccountYet')}
                variant="ghost"
                onPress={() => router.replace('/(auth)/register')}
                disabled={loginMutation.isPending}
                fullWidth
                testID="login-go-register-button"
              />
              <Button
                label={t('auth.login.backToWelcome')}
                variant="ghost"
                onPress={() => router.replace('/(auth)/welcome')}
                disabled={loginMutation.isPending}
                fullWidth
                testID="login-back-button"
              />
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
