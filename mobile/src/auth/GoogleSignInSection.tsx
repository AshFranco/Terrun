import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import {
  ApiError,
  getUserErrorMessage,
  useCurrentLegalDocumentsQuery,
  useGoogleLoginMutation,
} from '@/api';
import { Button } from '@/components';
import { t } from '@/i18n';
import type { AuthResponse } from '@/state';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { AuthBanner } from './AuthBanner';
import { extractGoogleIdToken, type GoogleClientConfig } from './googleSignIn';
import { LegalConsentCheckbox } from './LegalConsentCheckbox';

WebBrowser.maybeCompleteAuthSession();

export type GoogleSignInSectionProps = {
  config: GoogleClientConfig;
  disabled?: boolean;
  onSignedIn: (session: AuthResponse) => void;
  onError: (message: string) => void;
  onClearFeedback: () => void;
};

/**
 * Google Sign-In button and inline Law 172-13 consent confirmation for first-time Google accounts
 * (`CTZ-56`, `RF-04`, `D-82`). Mounted only when public Google client IDs are configured for the
 * active platform.
 */
export function GoogleSignInSection({
  config,
  disabled = false,
  onSignedIn,
  onError,
  onClearFeedback,
}: GoogleSignInSectionProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [request, , promptAsync] = Google.useAuthRequest({
    androidClientId: config.androidClientId,
    iosClientId: config.iosClientId,
    webClientId: config.webClientId,
    selectAccount: true,
  });

  const googleLoginMutation = useGoogleLoginMutation();
  const [isPrompting, setIsPrompting] = useState(false);

  // Kept strictly in component memory during the Law 172-13 consent step; never persisted locally
  const [pendingIdToken, setPendingIdToken] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const legalQuery = useCurrentLegalDocumentsQuery();
  const termsDoc = legalQuery.data?.find((doc) => doc.type === 'terms');
  const privacyDoc = legalQuery.data?.find((doc) => doc.type === 'privacy');

  useEffect(() => {
    return () => {
      setPendingIdToken(null);
    };
  }, []);

  const isBusy = disabled || isPrompting || googleLoginMutation.isPending;

  const submitGoogleToken = async (idToken: string, acceptedLegalDocumentIds?: string[]) => {
    try {
      const session = await googleLoginMutation.mutateAsync({
        idToken,
        acceptedLegalDocumentIds,
      });
      setPendingIdToken(null);
      setAcceptedTerms(false);
      setAcceptedPrivacy(false);
      setConsentError(null);
      onSignedIn(session);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CONSENT_REQUIRED') {
        setPendingIdToken(idToken);
        setAcceptedTerms(false);
        setAcceptedPrivacy(false);
        setConsentError(null);
        return;
      }

      setPendingIdToken(null);
      onError(getUserErrorMessage(error));
    }
  };

  const handleGooglePress = async () => {
    if (isBusy || !request) {
      return;
    }

    onClearFeedback();
    setConsentError(null);
    setIsPrompting(true);

    try {
      const authResult = await promptAsync();
      const extracted = extractGoogleIdToken(authResult);
      if (extracted.status === 'cancelled') {
        return;
      }
      if (extracted.status === 'error') {
        onError(extracted.message);
        return;
      }

      await submitGoogleToken(extracted.idToken);
    } catch {
      onError(t('auth.login.googleFailed'));
    } finally {
      setIsPrompting(false);
    }
  };

  const handleConsentConfirm = async () => {
    if (!pendingIdToken || isBusy) {
      return;
    }

    if (!acceptedTerms || !acceptedPrivacy) {
      setConsentError(t('auth.validation.consentsRequired'));
      return;
    }

    if (!termsDoc || !privacyDoc) {
      setConsentError(t('auth.register.legalLoadError'));
      return;
    }

    setConsentError(null);
    onClearFeedback();
    await submitGoogleToken(pendingIdToken, [termsDoc.id, privacyDoc.id]);
  };

  const handleConsentCancel = () => {
    setPendingIdToken(null);
    setAcceptedTerms(false);
    setAcceptedPrivacy(false);
    setConsentError(null);
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>{t('auth.login.googleDivider')}</Text>
        <View style={styles.dividerLine} />
      </View>

      {pendingIdToken ? (
        <View style={styles.consentBox} testID="google-consent-card">
          <Text style={styles.consentTitle}>{t('auth.login.googleConsentTitle')}</Text>
          <Text style={styles.consentSubtitle}>{t('auth.login.googleConsentSubtitle')}</Text>

          {consentError ? (
            <AuthBanner message={consentError} tone="error" testID="google-consent-error" />
          ) : null}

          {legalQuery.isPending ? (
            <View style={styles.legalLoadingRow}>
              <ActivityIndicator size="small" color={colors.brand.primary} />
              <Text style={styles.consentSubtitle}>{t('auth.register.loadingLegal')}</Text>
            </View>
          ) : legalQuery.isError || !termsDoc || !privacyDoc ? (
            <View style={styles.legalErrorBox}>
              <AuthBanner message={t('auth.register.legalLoadError')} tone="error" />
              <Button
                label={t('auth.register.retryLegal')}
                variant="secondary"
                onPress={() => void legalQuery.refetch()}
                fullWidth
                testID="google-consent-legal-retry"
              />
            </View>
          ) : (
            <View style={styles.checkboxGroup}>
              <LegalConsentCheckbox
                testID="google-consent-terms-checkbox"
                checked={acceptedTerms}
                onToggle={() => {
                  setAcceptedTerms((value) => !value);
                  if (consentError) {
                    setConsentError(null);
                  }
                }}
                label={t('auth.register.acceptTerms', { version: termsDoc.version })}
                openLinkLabel={t('auth.register.openTerms')}
                documentUrl={termsDoc.url}
                disabled={isBusy}
              />
              <LegalConsentCheckbox
                testID="google-consent-privacy-checkbox"
                checked={acceptedPrivacy}
                onToggle={() => {
                  setAcceptedPrivacy((value) => !value);
                  if (consentError) {
                    setConsentError(null);
                  }
                }}
                label={t('auth.register.acceptPrivacy', { version: privacyDoc.version })}
                openLinkLabel={t('auth.register.openPrivacy')}
                documentUrl={privacyDoc.url}
                disabled={isBusy}
              />
            </View>
          )}

          <Button
            label={t('auth.login.googleConsentSubmit')}
            onPress={() => void handleConsentConfirm()}
            loading={googleLoginMutation.isPending}
            disabled={isBusy || !termsDoc || !privacyDoc}
            fullWidth
            testID="google-consent-submit-button"
          />
          <Button
            label={t('auth.login.googleConsentCancel')}
            variant="ghost"
            onPress={handleConsentCancel}
            disabled={isBusy}
            fullWidth
            testID="google-consent-cancel-button"
          />
        </View>
      ) : (
        <Button
          label={t('auth.login.googleButton')}
          variant="secondary"
          onPress={() => void handleGooglePress()}
          loading={isPrompting || googleLoginMutation.isPending}
          disabled={isBusy || !request}
          fullWidth
          testID="login-google-button"
        />
      )}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      gap: spacing.md,
    },
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginVertical: spacing.xs,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border.subtle,
    },
    dividerText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    consentBox: {
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.elevated,
      gap: spacing.sm,
    },
    consentTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    consentSubtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    legalLoadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    legalErrorBox: {
      gap: spacing.sm,
    },
    checkboxGroup: {
      gap: spacing.xs,
    },
  });
}
