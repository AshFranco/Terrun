import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { layout, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { IconButton } from './IconButton';

export type ScreenHeaderProps = {
  title?: string;
  /** Without it there is no arrow. */
  onBack?: () => void;
  backLabel?: string;
  backDisabled?: boolean;
  backTestID?: string;
  /** Bigger title for the main screens, the ones of the tabs. */
  isLarge?: boolean;
  /** Buttons on the right (`IconButton`). */
  children?: React.ReactNode;
};

/** Top row of a screen: back arrow, title and its buttons. */
export function ScreenHeader({
  title,
  onBack,
  backLabel,
  backDisabled,
  backTestID,
  isLarge = false,
  children,
}: ScreenHeaderProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      {onBack ? (
        <IconButton
          icon="arrow-left"
          label={backLabel ?? t('common.back')}
          onPress={onBack}
          disabled={backDisabled}
          testID={backTestID}
        />
      ) : null}
      <Text
        style={[styles.title, isLarge && styles.titleLarge]}
        accessibilityRole={title ? 'header' : undefined}
        numberOfLines={1}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: {
      minHeight: layout.minTouchTargetSize + spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      // The arrow lines up with the content of the screen, not its touch area.
      marginHorizontal: -(spacing.sm + 2),
    },
    title: { ...typography.scale.titleMd, color: colors.text.primary, flex: 1 },
    titleLarge: { ...typography.scale.titleTab, marginLeft: spacing.sm + 2 },
  });
}
