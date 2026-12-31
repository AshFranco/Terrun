import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RunnerSummary } from '@/api';
import { t } from '@/i18n';
import { AvatarBadge } from '@/profile';
import { layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export type RunnerRowProps = {
  runner: RunnerSummary;
  /** Buttons at the end of the row, e.g. to answer a request. */
  children?: React.ReactNode;
};

/** A runner in a list; pressing the name opens the profile (P-16). */
export function RunnerRow({ runner, children }: RunnerRowProps): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('social.openRunner', { handle: runner.handle })}
        onPress={() => router.push(`/user/${runner.id}` as Href)}
        style={styles.identity}
        testID={`runner-${runner.id}`}
      >
        <AvatarBadge photoUrl={runner.photoUrl} displayName={runner.displayName} size={44} />
        <View style={styles.copy}>
          <Text style={styles.name} numberOfLines={1}>
            {runner.displayName}
          </Text>
          <Text style={styles.caption} numberOfLines={1}>
            {t('social.handleAndLevel', { handle: runner.handle, level: runner.level })}
          </Text>
        </View>
      </Pressable>
      {children}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    identity: {
      flex: 1,
      minHeight: layout.minTouchTargetSize,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    copy: { flex: 1 },
    name: { ...typography.scale.label, color: colors.text.primary },
    caption: { ...typography.scale.caption, color: colors.text.secondary },
  });
}
