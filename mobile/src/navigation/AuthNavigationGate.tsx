import { useNavigationContainerRef, useRouter, useSegments } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { sessionStore, useSessionStore } from '@/state';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { resolveAuthRedirect } from './authGate';

export type AuthNavigationGateProps = {
  children: React.ReactNode;
};

export function AuthNavigationGate({ children }: AuthNavigationGateProps): React.JSX.Element {
  const router = useRouter();
  const segments = useSegments();
  const navigationRef = useNavigationContainerRef();
  const status = useSessionStore((state) => state.status);
  const lastSignOutReason = useSessionStore((state) => state.lastSignOutReason);
  const isEmailVerified = useSessionStore((state) => state.user?.isEmailVerified ?? true);
  const { colors } = useTheme();

  useEffect(() => {
    void sessionStore.getState().hydrate();
  }, []);

  useEffect(() => {
    const target = resolveAuthRedirect(status, segments, lastSignOutReason, isEmailVerified);
    if (!target) {
      return;
    }

    if (navigationRef.isReady()) {
      router.replace(target);
      return;
    }

    const unsubscribe = navigationRef.addListener('state', () => {
      if (navigationRef.isReady()) {
        unsubscribe();
        router.replace(target);
      }
    });
    return unsubscribe;
  }, [isEmailVerified, lastSignOutReason, navigationRef, router, segments, status]);

  if (status === 'hydrating') {
    const styles = createStyles(colors);
    return (
      <View style={styles.loadingContainer} accessibilityRole="progressbar">
        <ActivityIndicator
          size="large"
          color={colors.brand.primary}
          testID="session-hydrating-indicator"
        />
        <Text style={styles.loadingLabel}>{t('auth.loadingSession')}</Text>
      </View>
    );
  }

  return <>{children}</>;
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    loadingContainer: {
      flex: 1,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      padding: spacing.xl,
    },
    loadingLabel: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
  });
}
