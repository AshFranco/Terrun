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
  /** Decorative map with a few zones. */
  drawing?: HeroDrawing;
  /** Real map instead of the drawing. It gets the height it has to fill, a bit under the sheet. */
  renderMap?: (height: number) => React.ReactNode;
  /** Map that stays visible over the sheet, below the status bar, in dp of a 390 wide screen. */
  visibleHeight: number;
  /**
   * With it, the map of the drawing gives up height, down to this one, before the content of the
   * sheet goes off the screen. Same unit as `visibleHeight`.
   */
  minVisibleHeight?: number;
  /** `false` when there is no map to credit. */
  hasMapCredit?: boolean;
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

/** The map takes the free height first, up to its maximum; the sheet gets what is left. */
const TOP_GROW = 1000;
/** One line at the corner of the map: with the largest text it would go over the header. */
const ATTRIBUTION_MAX_SCALE = 1.2;

/** Screen with a map at the top and its content in a sheet over it. */
export function HeroScreen({
  drawing,
  renderMap,
  visibleHeight,
  minVisibleHeight = visibleHeight,
  hasMapCredit = true,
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

  const scale = width / HERO_DESIGN_WIDTH;
  const topHeight = insets.top + visibleHeight * scale;
  const minTopHeight = insets.top + minVisibleHeight * scale;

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
        {drawing ? <MapHero drawing={drawing} topInset={insets.top} /> : null}
        {renderMap ? (
          <View style={[styles.map, { height: topHeight + radius.sheet }]}>
            {renderMap(topHeight + radius.sheet)}
          </View>
        ) : null}
        <View
          style={[
            styles.top,
            {
              paddingTop: insets.top,
              minHeight: minTopHeight,
              maxHeight: topHeight,
            },
          ]}
          testID={testID ? `${testID}-top` : undefined}
        >
          {header}
          {hasMapCredit ? (
            <Text
              pointerEvents="none"
              maxFontSizeMultiplier={ATTRIBUTION_MAX_SCALE}
              style={[styles.attribution, { bottom: spacing.xs + attributionLift }]}
            >
              {t('map.attribution')}
            </Text>
          ) : null}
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
    map: { position: 'absolute', top: 0, left: 0, right: 0 },
    top: { paddingHorizontal: spacing.xl, flexGrow: TOP_GROW, flexShrink: 0 },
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
