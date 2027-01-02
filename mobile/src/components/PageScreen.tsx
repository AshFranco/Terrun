import React, { useMemo } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, useTheme, type ColorPalette } from '@/theme';

import { ScreenHeader, type ScreenHeaderProps } from './ScreenHeader';

export type PageScreenProps = Omit<ScreenHeaderProps, 'children'> & {
  /** Buttons on the right of the title (`IconButton`). */
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  /** Main action, at the bottom when the content is short. */
  footer?: React.ReactNode;
  /** `false` when the content scrolls by itself, for example a `FlatList`. */
  scrolls?: boolean;
  /** The screen is above the tab bar, which already leaves room for the system buttons. */
  isTab?: boolean;
  testID?: string;
};

/** Plain screen: title row and content, without a map. */
export function PageScreen({
  headerActions,
  children,
  footer,
  scrolls = true,
  isTab = false,
  testID,
  ...header
}: PageScreenProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const bottom = isTab ? 0 : insets.bottom;

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID={testID}
    >
      <View style={styles.header}>
        <ScreenHeader {...header} isLarge={isTab}>
          {headerActions}
        </ScreenHeader>
      </View>
      {scrolls ? (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.main}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </ScrollView>
      ) : (
        <View style={styles.fixed}>{children}</View>
      )}
    </KeyboardAvoidingView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background.primary },
    header: { paddingHorizontal: spacing.xl },
    content: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.xs },
    main: { flexGrow: 1, gap: spacing.md },
    footer: { marginTop: spacing.xl, gap: spacing.xs },
    fixed: { flex: 1 },
  });
}
