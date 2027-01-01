import React, { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type RefreshControlProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { HERO_DESIGN_WIDTH, MapHero, type HeroDrawing } from './MapHero';

export type HeroScreenProps = {
  drawing: HeroDrawing;
  /** Map that stays visible over the sheet, below the status bar, in dp of a 390 wide screen. */
  visibleHeight: number;
  /** Moves the credit of the map up when something in the middle of the sheet goes over it. */
  attributionLift?: number;
  /** Over the map: usually a `ScreenHeader`. */
  header?: React.ReactNode;
  children: React.ReactNode;
  /** Actions at the end of the sheet; with a long content they go after it. */
  footer?: React.ReactNode;
  /** The screen is above the tab bar, which already leaves room for the system buttons. */
  isTab?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  testID?: string;
};

/** Screen with a map at the top and its content in a sheet over it. */
export function HeroScreen({
  drawing,
  visibleHeight,
  attributionLift = 0,
  header,
  children,
  footer,
  isTab = false,
  refreshControl,
  testID,
}: HeroScreenProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        testID={testID}
      >
        <MapHero drawing={drawing} topInset={insets.top} />
        <View
          style={[
            styles.top,
            {
              paddingTop: insets.top,
              height: insets.top + visibleHeight * (width / HERO_DESIGN_WIDTH),
            },
          ]}
        >
          {header}
          <Text style={[styles.attribution, { bottom: spacing.xs + attributionLift }]}>
            {t('map.attribution')}
          </Text>
        </View>
        <View style={[styles.sheet, { paddingBottom: spacing.lg + (isTab ? 0 : insets.bottom) }]}>
          <View style={styles.main}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background.primary },
    content: { flexGrow: 1, backgroundColor: colors.background.primary },
    top: { paddingHorizontal: spacing.xl },
    attribution: {
      ...typography.scale.caption,
      position: 'absolute',
      right: spacing.lg,
      color: colors.text.secondary,
    },
    sheet: {
      flexGrow: 1,
      backgroundColor: colors.background.surface,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl,
    },
    main: { flexGrow: 1 },
    footer: { marginTop: spacing.xl, gap: spacing.xs },
  });
}
