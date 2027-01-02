import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, type AppStateStatus } from 'react-native';

import { usePublicSettingsQuery } from '@/api';
import { AuthBanner } from '@/auth';
import { Button, HeroScreen, Icon, Notice, ScreenHeader, type HeroDrawing } from '@/components';
import { t } from '@/i18n';
import {
  CHECKING_PERMISSION_SNAPSHOT,
  enableDeviceLocationServices,
  markPermissionsOnboardingCompleted,
  NotificationPermissionCard,
  openDeviceSettings,
  readLocationPermissionsSnapshot,
  requestLocationPermissionsFlow,
  type LocationPermissionSnapshot,
} from '@/onboarding';
import { useSessionStore } from '@/state';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const DISCLOSURE_DRAWING: HeroDrawing = {
  height: 240,
  mapOffset: 150,
  origin: [160, 76],
  cells: [
    [0, 0, 'done'],
    [1, -1, 'done'],
    [1, 0, 'next'],
  ],
};
const GRANTED_DRAWING: HeroDrawing = {
  height: 428,
  mapOffset: 90,
  origin: [195, 175],
  cells: [
    [0, 0, 'done'],
    [0, -1, 'done'],
    [1, -1, 'done'],
    [1, 0, 'done'],
    [0, 1, 'done'],
    [-1, 1, 'done'],
    [-1, 0, 'done'],
  ],
};
const BLOCKED_DRAWING: HeroDrawing = { ...GRANTED_DRAWING, cells: [[0, 0, 'next']] };

/**
 * P-06 (`CTZ-46`, `RF-06`, `LLD §5.2`, `D-53`, `D-61`): prominent Spanish disclosure before any
 * native GPS dialog. Denying location permission or disabling GPS never breaks or locks the app.
 */
export default function PermissionsOnboardingScreen(): React.JSX.Element {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();
  const openedFromProfile = params.from === 'profile';
  const openedFromMap = params.from === 'map';
  const openedFromRecord = params.from === 'record';
  const sessionStatus = useSessionStore((state) => state.status);
  const publicSettingsQuery = usePublicSettingsQuery();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const rawTrimM = publicSettingsQuery.data?.privacy.routeTrimM;
  const routeTrimM =
    typeof rawTrimM === 'number' && Number.isFinite(rawTrimM) && rawTrimM > 0
      ? Math.round(rawTrimM)
      : null;

  const disclosureText =
    routeTrimM !== null
      ? t('onboarding.permissions.disclosureBody', { trimM: routeTrimM })
      : t('onboarding.permissions.disclosureBodyNoTrim');

  const [snapshot, setSnapshot] = useState<LocationPermissionSnapshot>(
    CHECKING_PERMISSION_SNAPSHOT,
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'info' } | null>(null);
  const requestingRef = useRef(false);

  const showError = useCallback((message: string) => setBanner({ message, tone: 'error' }), []);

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
    if (openedFromProfile || openedFromMap || openedFromRecord) {
      if (router.canGoBack()) {
        router.back();
      } else {
        const fallbackRoute = openedFromProfile
          ? '/(tabs)/profile'
          : openedFromRecord
            ? '/(tabs)/record'
            : '/(tabs)/map';
        router.replace(fallbackRoute);
      }
      return;
    }

    router.replace('/(tabs)/map');
  }, [openedFromMap, openedFromProfile, openedFromRecord, router]);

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
    if (snapshot.level === 'services_disabled' && snapshot.foregroundGranted) {
      const result = await enableDeviceLocationServices();
      if (result === 'enabled') {
        const next = await readLocationPermissionsSnapshot();
        setSnapshot(next);
        if (next.level === 'granted') {
          await navigateAway();
        }
        return;
      }

      if (result === 'failed') {
        setBanner({
          message: t('onboarding.permissions.errors.openSettingsFailed'),
          tone: 'error',
        });
      }
      return;
    }

    const opened = await openDeviceSettings();
    if (!opened) {
      setBanner({ message: t('onboarding.permissions.errors.openSettingsFailed'), tone: 'error' });
    }
  };

  const needsSettingsAction =
    snapshot.level === 'services_disabled' ||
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

  const isGranted = snapshot.level === 'granted';
  // Only the phone settings can change it. Otherwise the disclosure goes first: nothing asks for
  // the permission without it on the screen (LLD §5.2).
  const isBlocked = needsSettingsAction && !canPromptAgain;
  const isServicesDisabled = snapshot.level === 'services_disabled';

  return (
    <HeroScreen
      drawing={isGranted ? GRANTED_DRAWING : isBlocked ? BLOCKED_DRAWING : DISCLOSURE_DRAWING}
      visibleHeight={isGranted || isBlocked ? 300 : 112}
      header={
        router.canGoBack() ? (
          <ScreenHeader onBack={() => void navigateAway()} backTestID="permissions-back-button" />
        ) : null
      }
      footer={
        <>
          {isGranted ? (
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
              label={
                isServicesDisabled
                  ? t('onboarding.permissions.actions.enableDeviceLocation')
                  : t('onboarding.permissions.actions.openSettings')
              }
              onPress={() => void handleOpenSettings()}
              disabled={isRequesting}
              fullWidth
              testID="permissions-open-settings-button"
            />
          ) : null}

          {!isGranted ? (
            <Button
              label={continueLabel}
              variant="ghost"
              tone="neutral"
              onPress={() => void navigateAway()}
              disabled={isRequesting}
              fullWidth
              testID="permissions-skip-button"
            />
          ) : null}
        </>
      }
    >
      {isGranted || isBlocked ? (
        <View
          accessibilityLiveRegion="polite"
          testID={
            isGranted
              ? 'permissions-status-granted'
              : isServicesDisabled
                ? 'permissions-status-services-disabled'
                : 'permissions-status-denied'
          }
        >
          <View style={styles.statusIcon}>
            <Icon
              name={isGranted ? 'circle-check' : 'map-pin-off'}
              size={28}
              color={isGranted ? colors.success : undefined}
            />
          </View>
          <Text style={[styles.title, styles.statusTitle]} accessibilityRole="header">
            {isGranted
              ? t('onboarding.permissions.status.grantedTitle')
              : isServicesDisabled
                ? t('onboarding.permissions.status.servicesDisabledTitle')
                : t('onboarding.permissions.status.deniedTitle')}
          </Text>
          <Text style={styles.statusBody}>
            {isGranted
              ? t('onboarding.permissions.status.grantedBody')
              : isServicesDisabled
                ? t('onboarding.permissions.status.servicesDisabledBody')
                : t('onboarding.permissions.status.deniedBody')}
          </Text>
        </View>
      ) : (
        <>
          <Text style={styles.title} accessibilityRole="header">
            {t('onboarding.permissions.title')}
          </Text>
          <Text style={styles.disclosure} testID="permissions-disclosure-text">
            {disclosureText}
          </Text>
        </>
      )}

      {snapshot.level === 'denied' && !isBlocked ? (
        <View style={styles.notice}>
          <Notice
            icon="map-pin-off"
            title={t('onboarding.permissions.status.deniedTitle')}
            message={t('onboarding.permissions.status.deniedBody')}
            isAlert
            testID="permissions-status-denied"
          />
        </View>
      ) : null}

      <View style={styles.notice}>
        <NotificationPermissionCard onError={showError} />
      </View>

      {banner ? (
        <View style={styles.notice}>
          <AuthBanner message={banner.message} tone={banner.tone} testID="permissions-banner" />
        </View>
      ) : null}
    </HeroScreen>
  );
}

const STATUS_ICON_BOX = 52;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    title: { ...typography.scale.titleXl, color: colors.text.primary },
    disclosure: {
      ...typography.scale.bodyLg,
      color: colors.text.primary,
      marginTop: spacing.md + 2,
    },
    statusIcon: {
      width: STATUS_ICON_BOX,
      height: STATUS_ICON_BOX,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statusTitle: { marginTop: spacing.lg },
    statusBody: {
      ...typography.scale.bodyLg,
      color: colors.text.secondary,
      marginTop: spacing.sm,
    },
    notice: { marginTop: spacing.lg },
  });
}
