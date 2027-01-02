import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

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
import {
  Button,
  HeroScreen,
  LinkLine,
  ScreenHeader,
  TextField,
  type HeroDrawing,
} from '@/components';
import { t } from '@/i18n';
import { useBackPress } from '@/navigation';
import type { AuthResponse } from '@/state';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** First the access data, then how others will see the runner and the consents. */
type Step = 1 | 2;
const STEP_COUNT = 2;

const DRAWINGS: Readonly<Record<Step, HeroDrawing>> = {
  1: {
    height: 240,
    mapOffset: 150,
    origin: [160, 90],
    cells: [
      [0, 0, 'done'],
      [1, -1, 'next'],
    ],
  },
  2: {
    height: 240,
    mapOffset: 150,
    origin: [160, 76],
    cells: [
      [0, 0, 'done'],
      [1, -1, 'done'],
      [1, 0, 'next'],
    ],
  },
};

export default function RegisterScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const legalQuery = useCurrentLegalDocumentsQuery();
  const registerMutation = useRegisterMutation();
  const googleConfig = useMemo(() => readGoogleClientConfig(), []);
  const showGoogleSignIn = googleConfig.isConfigured && isNativeGoogleSignInAvailable();

  const [step, setStep] = useState<Step>(1);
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
  const isPending = registerMutation.isPending;

  const clearError = (field: keyof RegisterFieldErrors) => {
    setFieldErrors((current) =>
      current[field] === undefined ? current : { ...current, [field]: undefined },
    );
  };

  const goToFirstStep = useCallback(() => {
    if (!isPending) {
      setBannerError(null);
      setStep(1);
    }
  }, [isPending]);
  useBackPress(step === 2 ? goToFirstStep : null);

  const validate = () =>
    validateRegisterForm({
      displayName,
      handle,
      email,
      password,
      acceptedTerms,
      acceptedPrivacy,
    });

  const handleGoogleSignedIn = async (session: AuthResponse, isNewAccount: boolean) => {
    router.replace(await resolvePostGoogleSignInRoute(session, isNewAccount));
  };

  const handleContinue = () => {
    setBannerError(null);
    const errors = validate();
    const accessErrors = { email: errors.email, password: errors.password };
    setFieldErrors(accessErrors);
    if (!accessErrors.email && !accessErrors.password) {
      setStep(2);
    }
  };

  const handleSubmit = async () => {
    setBannerError(null);
    const validationErrors = validate();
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
      // The field with the problem has to be on screen.
      if (mapped.fieldErrors.email || mapped.fieldErrors.password) {
        setStep(1);
      }
    }
  };

  return (
    <HeroScreen
      // Each step starts at the top of the sheet.
      key={step}
      drawing={DRAWINGS[step]}
      visibleHeight={112}
      header={
        <ScreenHeader
          onBack={step === 1 ? () => router.replace('/(auth)/welcome') : goToFirstStep}
          backLabel={step === 1 ? t('auth.register.backToWelcome') : t('common.back')}
          backDisabled={isPending}
          backTestID="register-back-button"
        />
      }
      footer={
        step === 1 ? (
          <>
            <Button
              label={t('auth.register.continueButton')}
              onPress={handleContinue}
              fullWidth
              testID="register-continue-button"
            />
            <LinkLine
              question={t('auth.register.haveAccountQuestion')}
              action={t('auth.register.haveAccountAction')}
              onPress={() => router.replace('/(auth)/login')}
              testID="register-go-login-button"
            />
          </>
        ) : (
          <Button
            label={t('auth.register.submitButton')}
            onPress={() => void handleSubmit()}
            loading={isPending}
            disabled={!legalReady}
            fullWidth
            testID="register-submit-button"
          />
        )
      }
    >
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          {t('auth.register.title')}
        </Text>
        <Text style={styles.step}>{t('auth.register.stepCount', { step, total: STEP_COUNT })}</Text>
      </View>

      <View style={styles.form}>
        {bannerError ? (
          <AuthBanner message={bannerError} tone="error" testID="register-banner-error" />
        ) : null}

        {step === 1 ? (
          <>
            {showGoogleSignIn ? (
              <GoogleSignInSection
                config={googleConfig}
                divider="after"
                onSignedIn={handleGoogleSignedIn}
                onError={(message) => setBannerError(message)}
                onClearFeedback={() => setBannerError(null)}
              />
            ) : null}

            <TextField
              testID="register-email-input"
              label={t('auth.register.emailLabel')}
              placeholder={t('auth.register.emailPlaceholder')}
              icon="mail"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                clearError('email');
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              errorText={fieldErrors.email}
            />

            <PasswordField
              testID="register-password-input"
              label={t('auth.register.passwordLabel')}
              placeholder={t('auth.register.passwordPlaceholder')}
              helperText={t('auth.register.passwordHelper')}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                clearError('password');
              }}
              maxLength={PASSWORD_MAX_LENGTH}
              errorText={fieldErrors.password}
            />
          </>
        ) : (
          <>
            <TextField
              testID="register-display-name-input"
              label={t('auth.register.displayNameLabel')}
              placeholder={t('auth.register.displayNamePlaceholder')}
              icon="user"
              value={displayName}
              onChangeText={(value) => {
                setDisplayName(value);
                clearError('displayName');
              }}
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              autoCapitalize="words"
              errorText={fieldErrors.displayName}
              editable={!isPending}
            />

            <TextField
              testID="register-handle-input"
              label={t('auth.register.handleLabel')}
              placeholder={t('auth.register.handlePlaceholder')}
              helperText={t('auth.register.handleHelper')}
              icon="at"
              value={handle}
              onChangeText={(value) => {
                setHandle(value);
                clearError('handle');
              }}
              autoCapitalize="none"
              autoCorrect={false}
              errorText={fieldErrors.handle}
              editable={!isPending}
            />

            <View style={styles.consents}>
              {legalQuery.isPending ? (
                <View style={styles.legalLoadingRow}>
                  <ActivityIndicator color={colors.text.primary} />
                  <Text style={styles.legalLoadingText}>{t('auth.register.loadingLegal')}</Text>
                </View>
              ) : null}

              {!legalQuery.isPending && !legalReady ? (
                <>
                  <AuthBanner
                    message={t('auth.register.legalLoadError')}
                    tone="error"
                    testID="register-legal-load-error"
                  />
                  <Button
                    label={t('auth.register.retryLegal')}
                    variant="secondary"
                    onPress={() => void legalQuery.refetch()}
                    fullWidth
                    testID="register-retry-legal-button"
                  />
                </>
              ) : null}

              {termsDoc && privacyDoc ? (
                <>
                  <LegalConsentCheckbox
                    testID="register-terms-checkbox"
                    checked={acceptedTerms}
                    onToggle={() => {
                      setAcceptedTerms((current) => !current);
                      clearError('consents');
                    }}
                    label={t('auth.register.acceptTerms', { version: termsDoc.version })}
                    openLinkLabel={t('auth.register.openTerms')}
                    documentUrl={termsDoc.url}
                    disabled={isPending}
                  />
                  <LegalConsentCheckbox
                    testID="register-privacy-checkbox"
                    checked={acceptedPrivacy}
                    onToggle={() => {
                      setAcceptedPrivacy((current) => !current);
                      clearError('consents');
                    }}
                    label={t('auth.register.acceptPrivacy', { version: privacyDoc.version })}
                    openLinkLabel={t('auth.register.openPrivacy')}
                    documentUrl={privacyDoc.url}
                    disabled={isPending}
                  />
                </>
              ) : null}

              {fieldErrors.consents ? (
                <AuthBanner message={fieldErrors.consents} testID="register-consents-error" />
              ) : null}
            </View>
          </>
        )}
      </View>
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    title: { ...typography.scale.titleXl, color: colors.text.primary, flexShrink: 1 },
    step: { ...typography.scale.body, color: colors.text.secondary },
    form: { marginTop: spacing.lg, gap: spacing.lg },
    consents: { gap: spacing.sm },
    legalLoadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    legalLoadingText: { ...typography.scale.body, color: colors.text.secondary },
  });
}
