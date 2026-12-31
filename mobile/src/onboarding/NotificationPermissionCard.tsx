import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { icon, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { openDeviceSettings } from './locationPermissions';
import {
  readNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionLevel,
} from './notificationPermission';

export type NotificationPermissionCardProps = {
  /** The dialog or the settings could not open; P-06 shows the message in its banner. */
  onError: (message: string) => void;
};

/**
 * Notification card of P-06 (CTZ-33, D-53, drawings approved by Diana in #247, 29/12). Its buttons
 * are secondary: the main one of the screen is still the location one. «Más tarde» hides it for
 * this visit; P-08 keeps its row while the permission is missing.
 */
export function NotificationPermissionCard({
  onError,
}: NotificationPermissionCardProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [level, setLevel] = useState<NotificationPermissionLevel | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isPostponed, setIsPostponed] = useState(false);
  const requestingRef = useRef(false);

  const refresh = useCallback(async () => {
    // The Android dialog also makes the app active again: its answer wins
    if (requestingRef.current) {
      return;
    }
    const next = await readNotificationPermission();
    if (!requestingRef.current) {
      setLevel(next);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const handleRequest = async () => {
    if (requestingRef.current) {
      return;
    }
    requestingRef.current = true;
    setIsRequesting(true);
    const result = await requestNotificationPermission();
    requestingRef.current = false;
    setIsRequesting(false);
    setLevel(result.level);
    if (result.error) {
      onError(t('onboarding.permissions.errors.requestFailed'));
    }
  };

  const handleOpenSettings = async () => {
    if (!(await openDeviceSettings())) {
      onError(t('onboarding.permissions.errors.openSettingsFailed'));
    }
  };

  if (level === null || level === 'not_required' || isPostponed) {
    return null;
  }

  if (level === 'granted') {
    return (
      <Card style={styles.card} testID="permissions-notifications-granted">
        <View style={styles.status} accessibilityLiveRegion="polite">
          <View style={styles.statusRow}>
            <Ionicons
              name="checkmark-circle-outline"
              size={icon.size}
              color={colors.territory.own}
            />
            <Text style={styles.statusTitle}>
              {t('onboarding.permissions.notifications.grantedTitle')}
            </Text>
          </View>
          <Text style={styles.statusBody}>
            {t('onboarding.permissions.notifications.grantedBody')}
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card style={styles.card} testID="permissions-notifications-card">
      <View style={styles.headerRow}>
        <View style={styles.iconCircle}>
          <Ionicons name="notifications" size={20} color={colors.brand.onPrimary} />
        </View>
        <Text style={styles.title}>{t('onboarding.permissions.notifications.title')}</Text>
      </View>
      <Text style={styles.body}>{t('onboarding.permissions.notifications.body')}</Text>

      {level === 'undetermined' ? null : (
        <View
          style={styles.status}
          accessibilityLiveRegion="polite"
          testID={`permissions-notifications-${level}`}
        >
          <View style={styles.statusRow}>
            <Ionicons
              name={level === 'denied' ? 'notifications-off-outline' : 'settings-outline'}
              size={icon.size}
              color={colors.text.primary}
            />
            <Text style={styles.statusTitle}>
              {level === 'denied'
                ? t('onboarding.permissions.notifications.deniedTitle')
                : t('onboarding.permissions.notifications.blockedTitle')}
            </Text>
          </View>
          <Text style={styles.statusBody}>
            {level === 'denied'
              ? t('onboarding.permissions.notifications.deniedBody')
              : t('onboarding.permissions.notifications.blockedBody')}
          </Text>
        </View>
      )}

      <View style={styles.actions}>
        {level === 'blocked' ? (
          <Button
            label={t('onboarding.permissions.actions.openSettings')}
            variant="secondary"
            onPress={() => void handleOpenSettings()}
            fullWidth
            testID="permissions-notifications-settings"
          />
        ) : (
          <Button
            label={
              level === 'denied'
                ? t('onboarding.permissions.actions.retryLocation')
                : t('onboarding.permissions.notifications.allow')
            }
            variant="secondary"
            onPress={() => void handleRequest()}
            loading={isRequesting}
            fullWidth
            testID="permissions-notifications-allow"
          />
        )}
        {level === 'undetermined' ? (
          <Button
            label={t('onboarding.permissions.notifications.later')}
            variant="ghost"
            onPress={() => setIsPostponed(true)}
            disabled={isRequesting}
            fullWidth
            testID="permissions-notifications-later"
          />
        ) : null}
      </View>
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    iconCircle: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { ...typography.scale.titleMd, color: colors.text.primary, flex: 1 },
    body: { ...typography.scale.body, color: colors.text.primary },
    status: { gap: spacing.xs },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    statusTitle: {
      ...typography.scale.label,
      ...typography.font.bold,
      color: colors.text.primary,
      flex: 1,
    },
    statusBody: { ...typography.scale.caption, color: colors.text.secondary },
    actions: { gap: spacing.xs },
  });
}
