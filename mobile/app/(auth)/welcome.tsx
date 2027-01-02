import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageRequireSource,
} from 'react-native';

import { useCurrentLegalDocumentsQuery } from '@/api';
import { Button, HeroScreen, type HeroDrawing } from '@/components';
import { t } from '@/i18n';
import { layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';

/* eslint-disable @typescript-eslint/no-require-imports */
const LOGOS = {
  dark: require('../../assets/brand/lockup-dark.png') as ImageRequireSource,
  light: require('../../assets/brand/lockup-light.png') as ImageRequireSource,
} as const;
/* eslint-enable @typescript-eslint/no-require-imports */
/** Official file: 800 x 260. */
const LOGO_SIZE = { width: 132, height: 43 } as const;

/** Room for the logo: on a short screen the legal links matter more than the map (RF-12). */
const MIN_MAP_HEIGHT = 98;

const DRAWING: HeroDrawing = {
  height: 560,
  mapOffset: 70,
  mapWidth: 560,
  cellRadius: 36,
  origin: [120, 250],
  cells: [
    [0, 0, 'done'],
    [1, 0, 'done'],
    [0, 1, 'done'],
    [1, -1, 'done'],
    [2, -1, 'joined'],
    [2, 0, 'joined'],
    [3, -1, 'joined'],
    [-1, 1, 'done'],
    [3, -2, 'next'],
  ],
};

export default function WelcomeScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { data: legalDocuments } = useCurrentLegalDocumentsQuery();

  const termsDoc = legalDocuments?.find((doc) => doc.type === 'terms');
  const privacyDoc = legalDocuments?.find((doc) => doc.type === 'privacy');

  return (
    <HeroScreen
      drawing={DRAWING}
      visibleHeight={464}
      minVisibleHeight={MIN_MAP_HEIGHT}
      testID="welcome-screen"
      header={
        <Image
          source={LOGOS[scheme]}
          style={styles.logo}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel={t('app.name')}
        />
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        {t('auth.welcome.title')}
      </Text>
      <Text style={styles.subtitle}>{t('auth.welcome.subtitle')}</Text>

      <View style={styles.actions}>
        <Button
          label={t('auth.welcome.registerButton')}
          onPress={() => router.push('/(auth)/register')}
          fullWidth
          testID="welcome-register-button"
        />
        <Button
          label={t('auth.welcome.loginButton')}
          variant="secondary"
          onPress={() => router.push('/(auth)/login')}
          fullWidth
          testID="welcome-login-button"
        />
      </View>

      {termsDoc && privacyDoc ? (
        <View style={styles.legal} testID="welcome-legal-footer">
          <Pressable
            testID="welcome-terms-link"
            onPress={() => void Linking.openURL(termsDoc.url)}
            accessibilityRole="link"
            accessibilityLabel={t('auth.welcome.termsLink', { version: termsDoc.version })}
            style={styles.legalLink}
          >
            <Text style={styles.legalText}>
              {t('auth.welcome.termsLink', { version: termsDoc.version })}
            </Text>
          </Pressable>
          <Pressable
            testID="welcome-privacy-link"
            onPress={() => void Linking.openURL(privacyDoc.url)}
            accessibilityRole="link"
            accessibilityLabel={t('auth.welcome.privacyLink', { version: privacyDoc.version })}
            style={styles.legalLink}
          >
            <Text style={styles.legalText}>
              {t('auth.welcome.privacyLink', { version: privacyDoc.version })}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    logo: { ...LOGO_SIZE, marginTop: spacing.xl },
    title: {
      ...typography.scale.headline,
      color: colors.text.primary,
      marginTop: spacing.xs,
    },
    subtitle: {
      ...typography.scale.bodyLg,
      color: colors.text.secondary,
      marginTop: spacing.sm,
    },
    actions: { marginTop: spacing.xl, gap: spacing.sm + 2 },
    legal: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    legalLink: {
      minHeight: layout.minTouchTargetSize,
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
    },
    legalText: {
      ...typography.scale.note,
      color: colors.text.secondary,
      textDecorationLine: 'underline',
    },
  });
}
