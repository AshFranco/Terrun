import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t, type TranslationKey } from '@/i18n';
import { space, textStyles, uppercaseTracking, useTheme, type ColorTokens } from '@/theme';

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

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg.base,
      alignItems: 'center',
      justifyContent: 'center',
      padding: space[5],
    },
    card: { width: '100%', alignItems: 'center', padding: space[6] },
    badge: {
      ...textStyles.label,
      color: colors.brand.accent,
      letterSpacing: uppercaseTracking(textStyles.label.fontSize),
      textTransform: 'uppercase',
    },
    title: { ...textStyles.titleLg, color: colors.text.primary, textAlign: 'center' },
    subtitle: { ...textStyles.body, color: colors.text.secondary, textAlign: 'center' },
  });
}
