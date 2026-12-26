import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCurrentLegalDocumentsQuery, useRegisterMutation } from '@/api';
import {
  AuthBanner,
  DISPLAY_NAME_MAX_LENGTH,
  GoogleSignInSection,
  isNativeGoogleSignInAvailable,
  LegalConsentCheckbox,
  mapAuthApiError,
  normalizeHandle,
  PASSWORD_MAX_LENGTH,
  PasswordField,
  readGoogleClientConfig,
  resolvePostGoogleSignInRoute,
  validateRegisterForm,
  type RegisterFieldErrors,
} from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import type { AuthResponse } from '@/state';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function RegisterScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const legalQuery = useCurrentLegalDocumentsQuery();
  const registerMutation = useRegisterMutation();
  const googleConfig = useMemo(() => readGoogleClientConfig(), []);
  const showGoogleSignIn = googleConfig.isConfigured && isNativeGoogleSignInAvailable();

  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);

  const termsDoc = legalQuery.data?.find((doc) => doc.type === 'terms');
  const privacyDoc = legalQuery.data?.find((doc) => doc.type === 'privacy');
  const legalReady = Boolean(termsDoc && privacyDoc);

  const handleGoogleSignedIn = async (session: AuthResponse) => {
    router.replace(await resolvePostGoogleSignInRoute(session));
  };

  const handleSubmit = async () => {
    setBannerError(null);
    const validationErrors = validateRegisterForm({
      displayName,
      handle,
      email,
      password,
      acceptedTerms,
      acceptedPrivacy,
    });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0 || !termsDoc || !privacyDoc) {
      return;
    }

    try {
      await registerMutation.mutateAsync({
        displayName: displayName.trim(),
        handle: normalizeHandle(handle),
        email: email.trim(),
        password,
        acceptedLegalDocumentIds: [termsDoc.id, privacyDoc.id],
      });
      router.replace('/(auth)/verify-email');
    } catch (error) {
      const mapped = mapAuthApiError(error);
      setFieldErrors(mapped.fieldErrors);
      setBannerError(mapped.bannerMessage);
    }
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
            <Text style={styles.title}>{t('auth.register.title')}</Text>
            <Text style={styles.subtitle}>{t('auth.register.subtitle')}</Text>

            {bannerError ? (
              <AuthBanner message={bannerError} tone="error" testID="register-banner-error" />
            ) : null}

            <TextField
              testID="register-display-name-input"
              label={t('auth.register.displayNameLabel')}
              placeholder={t('auth.register.displayNamePlaceholder')}
              value={displayName}
              onChangeText={(value) => {
                setDisplayName(value);
                if (fieldErrors.displayName) {
                  setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
                }
              }}
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              autoCapitalize="words"
              errorText={fieldErrors.displayName}
              editable={!registerMutation.isPending}
            />

            <TextField
              testID="register-handle-input"
              label={t('auth.register.handleLabel')}
              placeholder={t('auth.register.handlePlaceholder')}
              helperText={t('auth.register.handleHelper')}
              value={handle}
              onChangeText={(value) => {
                setHandle(value);
                if (fieldErrors.handle) {
                  setFieldErrors((prev) => ({ ...prev, handle: undefined }));
                }
              }}
              autoCapitalize="none"
              autoCorrect={false}
              errorText={fieldErrors.handle}
              editable={!registerMutation.isPending}
            />

            <TextField
              testID="register-email-input"
              label={t('auth.register.emailLabel')}
              placeholder={t('auth.register.emailPlaceholder')}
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
              errorText={fieldErrors.email}
              editable={!registerMutation.isPending}
            />

            <PasswordField
              testID="register-password-input"
              label={t('auth.register.passwordLabel')}
              placeholder={t('auth.register.passwordPlaceholder')}
              helperText={t('auth.register.passwordHelper')}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              maxLength={PASSWORD_MAX_LENGTH}
              errorText={fieldErrors.password}
              editable={!registerMutation.isPending}
            />

            <View style={styles.legalSection}>
              <Text style={styles.legalHeading}>{t('auth.register.legalSectionTitle')}</Text>

              {legalQuery.isPending ? (
                <View style={styles.legalLoadingRow}>
                  <ActivityIndicator color={colors.brand.primary} />
                  <Text style={styles.legalLoadingText}>{t('auth.register.loadingLegal')}</Text>
                </View>
              ) : null}

              {!legalQuery.isPending && !legalReady ? (
                <View style={styles.legalErrorBox}>
                  <AuthBanner
                    message={t('auth.register.legalLoadError')}
                    tone="error"
                    testID="register-legal-load-error"
                  />
                  <Button
                    label={t('auth.register.retryLegal')}
                    variant="secondary"
                    onPress={() => void legalQuery.refetch()}
                    testID="register-retry-legal-button"
                  />
                </View>
              ) : null}

              {termsDoc && privacyDoc ? (
                <>
                  <LegalConsentCheckbox
                    testID="register-terms-checkbox"
                    checked={acceptedTerms}
                    onToggle={() => {
                      setAcceptedTerms((prev) => !prev);
                      if (fieldErrors.consents) {
                        setFieldErrors((prev) => ({ ...prev, consents: undefined }));
                      }
                    }}
                    label={t('auth.register.acceptTerms', { version: termsDoc.version })}
                    openLinkLabel={t('auth.register.openTerms')}
                    documentUrl={termsDoc.url}
                    disabled={registerMutation.isPending}
                  />
                  <LegalConsentCheckbox
                    testID="register-privacy-checkbox"
                    checked={acceptedPrivacy}
                    onToggle={() => {
                      setAcceptedPrivacy((prev) => !prev);
                      if (fieldErrors.consents) {
                        setFieldErrors((prev) => ({ ...prev, consents: undefined }));
                      }
                    }}
                    label={t('auth.register.acceptPrivacy', { version: privacyDoc.version })}
                    openLinkLabel={t('auth.register.openPrivacy')}
                    documentUrl={privacyDoc.url}
                    disabled={registerMutation.isPending}
                  />
                </>
              ) : null}

              {fieldErrors.consents ? (
                <Text
                  style={styles.consentError}
                  accessibilityRole="alert"
                  testID="register-consents-error"
                >
                  {fieldErrors.consents}
                </Text>
              ) : null}
            </View>

            <View style={styles.actions}>
              <Button
                label={t('auth.register.submitButton')}
                onPress={() => void handleSubmit()}
                loading={registerMutation.isPending}
                disabled={!legalReady}
                fullWidth
                testID="register-submit-button"
              />
              {showGoogleSignIn ? (
                <GoogleSignInSection
                  config={googleConfig}
                  disabled={registerMutation.isPending}
                  onSignedIn={handleGoogleSignedIn}
                  onError={(message) => setBannerError(message)}
                  onClearFeedback={() => setBannerError(null)}
                />
              ) : null}
              <Button
                label={t('auth.register.alreadyHaveAccount')}
                variant="ghost"
                onPress={() => router.replace('/(auth)/login')}
                disabled={registerMutation.isPending}
                fullWidth
                testID="register-go-login-button"
              />
              <Button
                label={t('auth.register.backToWelcome')}
                variant="ghost"
                onPress={() => router.replace('/(auth)/welcome')}
                disabled={registerMutation.isPending}
                fullWidth
                testID="register-back-button"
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
    legalSection: {
      marginTop: spacing.xs,
      gap: spacing.sm,
    },
    legalHeading: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    legalLoadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    legalLoadingText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    legalErrorBox: {
      gap: spacing.sm,
    },
    consentError: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    actions: {
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
  });
}
