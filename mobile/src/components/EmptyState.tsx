import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { HexBadge } from './HexBadge';
import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export type EmptyStateProps = {
  icon: IconName;
  title: string;
  message?: string;
  /** What to do next, usually a button. */
  children?: React.ReactNode;
  testID?: string;
};

/** A list with nothing in it, or one that could not be loaded: what it means and what to do. */
export function EmptyState({
  icon,
  title,
  message,
  children,
  testID,
}: EmptyStateProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.container} testID={testID}>
      <HexBadge size={120} fill="none" strokeWidth={2} dashed>
        <Icon name={icon} size={36} />
      </HexBadge>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xxl,
      gap: spacing.sm,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
    message: { ...typography.scale.body, color: colors.text.secondary, textAlign: 'center' },
    actions: { alignSelf: 'stretch', marginTop: spacing.md, gap: spacing.sm },
  });
}
