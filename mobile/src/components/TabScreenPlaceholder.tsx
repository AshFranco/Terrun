import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t, type TranslationKey } from '@/i18n';
import { spacing, typography, uppercaseTracking, useTheme, type ColorPalette } from '@/theme';

import { Card } from './Card';

export type TabScreenPlaceholderProps = {
  titleKey: TranslationKey;
  subtitleKey: TranslationKey;
};

export function TabScreenPlaceholder({
  titleKey,
  subtitleKey,
}: TabScreenPlaceholderProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Text style={styles.badge}>{t('app.name')}</Text>
        <Text style={styles.title}>{t(titleKey)}</Text>
        <Text style={styles.subtitle}>{t(subtitleKey)}</Text>
      </Card>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    card: { width: '100%', alignItems: 'center', padding: spacing.xxl },
    badge: {
      ...typography.scale.label,
      color: colors.brand.primary,
      letterSpacing: uppercaseTracking(typography.scale.label.fontSize),
      textTransform: 'uppercase',
    },
    title: { ...typography.scale.titleLg, color: colors.text.primary, textAlign: 'center' },
    subtitle: { ...typography.scale.body, color: colors.text.secondary, textAlign: 'center' },
  });
}
