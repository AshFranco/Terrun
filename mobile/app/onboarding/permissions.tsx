import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t, type TranslationKey } from '@/i18n';
import {
  CHECKING_PERMISSION_SNAPSHOT,
  markPermissionsOnboardingCompleted,
  openDeviceSettings,
  readLocationPermissionsSnapshot,
  requestLocationPermissionsFlow,
  type LocationPermissionSnapshot,
} from '@/onboarding';
import { useSessionStore } from '@/state';
import {
  radius,
  spacing,
  typography,
  uppercaseTracking,
  useTheme,
  type ColorPalette,
} from '@/theme';

type HighlightItem = {
  icon: keyof typeof Ionicons.glyphMap;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
};

const HIGHLIGHTS: readonly HighlightItem[] = [
  {
    icon: 'play-circle-outline',
    titleKey: 'onboarding.permissions.highlights.activeOnlyTitle',
    bodyKey: 'onboarding.permissions.highlights.activeOnlyBody',
  },
  {
    icon: 'lock-closed-outline',
    titleKey: 'onboarding.permissions.highlights.backgroundTitle',
    bodyKey: 'onboarding.permissions.highlights.backgroundBody',
  },
  {
    icon: 'shield-checkmark-outline',
    titleKey: 'onboarding.permissions.highlights.privacyTitle',
    bodyKey: 'onboarding.permissions.highlights.privacyBody',
  },
];

/**
 * P-06 (`CTZ-46`, `RF-06`, `LLD §5.2`): prominent Spanish disclosure before any native GPS dialog.
 * Denying location permission or disabling GPS never breaks or locks the app.
 */
export default function PermissionsOnboardingScreen(): React.JSX.Element {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();
  const openedFromProfile = params.from === 'profile';
  const sessionStatus = useSessionStore((state) => state.status);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [snapshot, setSnapshot] = useState<LocationPermissionSnapshot>(
    CHECKING_PERMISSION_SNAPSHOT,
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'info' } | null>(null);
  const requestingRef = useRef(false);

  const refreshStatus = useCallback(async () => {
    if (sessionStatus !== 'authenticated') {
      return;
    }

    const next = await readLocationPermissionsSnapshot();
    setSnapshot(next);
  }, [sessionStatus]);

  useEffect(() => {
    if (sessionStatus !== 'authenticated') {
      return undefined;
    }

    void refreshStatus();

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void refreshStatus();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [refreshStatus, sessionStatus]);

  const navigateAway = useCallback(async () => {
    await markPermissionsOnboardingCompleted();
    if (openedFromProfile) {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)/profile');
      }
      return;
    }

    router.replace('/(tabs)/map');
  }, [openedFromProfile, router]);

  const handleRequestLocation = async () => {
    if (requestingRef.current) {
      return;
    }

    requestingRef.current = true;
    setIsRequesting(true);
    setBanner(null);

    try {
      const result = await requestLocationPermissionsFlow();
      setSnapshot(result.snapshot);

      if (result.error === 'request_failed') {
        setBanner({ message: t('onboarding.permissions.errors.requestFailed'), tone: 'error' });
        return;
      }

      if (result.snapshot.level === 'granted') {
        await navigateAway();
      }
    } finally {
      requestingRef.current = false;
      setIsRequesting(false);
    }
  };

  const handleOpenSettings = async () => {
    setBanner(null);
    const opened = await openDeviceSettings();
    if (!opened) {
      setBanner({ message: t('onboarding.permissions.errors.openSettingsFailed'), tone: 'error' });
    }
  };

  const needsSettingsAction =
    snapshot.level === 'services_disabled' ||
    snapshot.level === 'foreground_only' ||
    (snapshot.level === 'denied' && !snapshot.canAskAgain);

  const canPromptAgain =
    snapshot.level === 'undetermined' ||
    (snapshot.level === 'denied' && snapshot.canAskAgain) ||
    snapshot.level === 'checking';

  const continueLabel = openedFromProfile
    ? t('onboarding.permissions.actions.backToProfile')
    : snapshot.level === 'granted'
      ? t('onboarding.permissions.actions.continueToApp')
      : t('onboarding.permissions.actions.continueLater');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerBlock}>
          <Text style={styles.eyebrow}>{t('onboarding.permissions.eyebrow')}</Text>
          <Text style={styles.title} accessibilityRole="header">
            {t('onboarding.permissions.title')}
          </Text>
          <Text style={styles.subtitle}>{t('onboarding.permissions.subtitle')}</Text>
        </View>

        {banner ? (
          <AuthBanner message={banner.message} tone={banner.tone} testID="permissions-banner" />
        ) : null}

        <Card style={styles.disclosureCard} testID="permissions-disclosure-card">
          <View style={styles.cardHeaderRow}>
            <View style={styles.iconCircle}>
              <Ionicons name="location" size={20} color={colors.brand.onPrimary} />
            </View>
            <Text style={styles.sectionTitle}>{t('onboarding.permissions.disclosureTitle')}</Text>
          </View>
          <Text style={styles.disclosureBody} testID="permissions-disclosure-text">
            {t('onboarding.permissions.disclosureBody')}
          </Text>

          <View style={styles.highlightsList}>
            {HIGHLIGHTS.map((item) => (
              <View key={item.titleKey} style={styles.highlightRow}>
                <Ionicons
                  name={item.icon}
                  size={20}
                  color={colors.brand.primary}
                  style={styles.highlightIcon}
                />
                <View style={styles.highlightTextBlock}>
                  <Text style={styles.highlightTitle}>{t(item.titleKey)}</Text>
                  <Text style={styles.highlightBody}>{t(item.bodyKey)}</Text>
                </View>
              </View>
            ))}
          </View>
        </Card>

        <Card style={styles.statusCard} testID="permissions-status-card">
          <View accessibilityLiveRegion="polite">
            {snapshot.level === 'checking' ? (
              <View style={styles.checkingRow}>
                <ActivityIndicator size="small" color={colors.brand.primary} />
                <Text style={styles.statusBody}>{t('onboarding.permissions.status.checking')}</Text>
              </View>
            ) : null}

            {snapshot.level === 'undetermined' ? (
              <Text style={styles.statusBody} testID="permissions-status-undetermined">
                {t('onboarding.permissions.status.undetermined')}
              </Text>
            ) : null}

            {snapshot.level === 'granted' ? (
              <View style={styles.statusBlock} testID="permissions-status-granted">
                <Text style={styles.statusTitleGranted}>
                  {t('onboarding.permissions.status.grantedTitle')}
                </Text>
                <Text style={styles.statusBody}>
                  {t('onboarding.permissions.status.grantedBody')}
                </Text>
              </View>
            ) : null}

            {snapshot.level === 'foreground_only' ? (
              <View style={styles.statusBlock} testID="permissions-status-foreground-only">
                <Text style={styles.statusTitle}>
                  {t('onboarding.permissions.status.foregroundOnlyTitle')}
                </Text>
                <Text style={styles.statusBody}>
                  {t('onboarding.permissions.status.foregroundOnlyBody')}
                </Text>
              </View>
            ) : null}

            {snapshot.level === 'denied' ? (
              <View style={styles.statusBlock} testID="permissions-status-denied">
                <Text style={styles.statusTitle}>
                  {t('onboarding.permissions.status.deniedTitle')}
                </Text>
                <Text style={styles.statusBody}>
                  {t('onboarding.permissions.status.deniedBody')}
                </Text>
              </View>
            ) : null}

            {snapshot.level === 'services_disabled' ? (
              <View style={styles.statusBlock} testID="permissions-status-services-disabled">
                <Text style={styles.statusTitle}>
                  {t('onboarding.permissions.status.servicesDisabledTitle')}
                </Text>
                <Text style={styles.statusBody}>
                  {t('onboarding.permissions.status.servicesDisabledBody')}
                </Text>
              </View>
            ) : null}
          </View>
        </Card>

        {/* Slot reserved for CTZ-55 (Expo Push token registration via POST /me/devices) */}
        <Card style={styles.notificationsCard} testID="permissions-notifications-slot">
          <View style={styles.cardHeaderRow}>
            <Ionicons name="notifications-outline" size={20} color={colors.text.secondary} />
            <Text style={styles.notificationsTitle}>
              {t('onboarding.permissions.notifications.title')}
            </Text>
          </View>
          <Text style={styles.statusBody}>{t('onboarding.permissions.notifications.body')}</Text>
        </Card>

        <View style={styles.actions}>
          {snapshot.level === 'granted' ? (
            <Button
              label={continueLabel}
              onPress={() => void navigateAway()}
              fullWidth
              testID="permissions-continue-button"
            />
          ) : null}

          {canPromptAgain ? (
            <Button
              label={
                snapshot.level === 'denied'
                  ? t('onboarding.permissions.actions.retryLocation')
                  : t('onboarding.permissions.actions.allowLocation')
              }
              onPress={() => void handleRequestLocation()}
              loading={isRequesting}
              disabled={snapshot.level === 'checking' || isRequesting}
              fullWidth
              testID="permissions-allow-button"
            />
          ) : null}

          {needsSettingsAction ? (
            <Button
              label={t('onboarding.permissions.actions.openSettings')}
              variant={canPromptAgain ? 'secondary' : 'primary'}
              onPress={() => void handleOpenSettings()}
              disabled={isRequesting}
              fullWidth
              testID="permissions-open-settings-button"
            />
          ) : null}

          {snapshot.level !== 'granted' ? (
            <Button
              label={continueLabel}
              variant="ghost"
              onPress={() => void navigateAway()}
              disabled={isRequesting}
              fullWidth
              testID="permissions-skip-button"
            />
          ) : null}
        </View>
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
      padding: spacing.xl,
      gap: spacing.md,
    },
    headerBlock: {
      gap: spacing.xs,
    },
    eyebrow: {
      ...typography.scale.caption,
      ...typography.font.bold,
      color: colors.brand.primary,
      letterSpacing: uppercaseTracking(typography.scale.caption.fontSize),
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    disclosureCard: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    iconCircle: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
      flex: 1,
    },
    disclosureBody: {
      ...typography.scale.body,
      color: colors.text.primary,
    },
    highlightsList: {
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    highlightRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    highlightIcon: {
      marginTop: 2,
    },
    highlightTextBlock: {
      flex: 1,
      gap: 2,
    },
    highlightTitle: {
      ...typography.scale.label,
      ...typography.font.bold,
      color: colors.text.primary,
    },
    highlightBody: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    statusCard: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    checkingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    statusBlock: {
      gap: spacing.xs,
    },
    statusTitle: {
      ...typography.scale.label,
      ...typography.font.bold,
      color: colors.text.primary,
    },
    statusTitleGranted: {
      ...typography.scale.label,
      ...typography.font.bold,
      color: colors.territory.own,
    },
    statusBody: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    notificationsCard: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    notificationsTitle: {
      ...typography.scale.label,
      ...typography.font.medium,
      color: colors.text.primary,
      flex: 1,
    },
    actions: {
      marginTop: spacing.xs,
      gap: spacing.xs,
    },
  });
}
