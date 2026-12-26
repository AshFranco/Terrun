import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type DimensionValue,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radius, spacing, useTheme, type ColorPalette } from '@/theme';

import { useReduceMotion } from './useReduceMotion';

/** Shimmer sweep cycle duration (ms): smooth left-to-right highlight every 1.4 s. */
export const SHIMMER_DURATION_MS = 1400;

const SHIMMER_BAND_WIDTH_RATIO = 0.45;
const SHIMMER_MIN_BAND_WIDTH = 72;
const SHIMMER_HIGHLIGHT_OPACITY = 0.35;
const DEFAULT_CONTAINER_WIDTH = 240;

export type SkeletonBlockProps = {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Single shimmering skeleton placeholder matching final content dimensions without spinners.
 * Degrades cleanly to a static surface when OS Reduce Motion is enabled.
 */
export function SkeletonBlock({
  width,
  height,
  borderRadius = radius.sm,
  style,
  testID,
}: SkeletonBlockProps): React.JSX.Element {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [measuredWidth, setMeasuredWidth] = useState<number>(
    typeof width === 'number' ? width : DEFAULT_CONTAINER_WIDTH,
  );
  const translateX = useRef(new Animated.Value(0)).current;

  const bandWidth = Math.max(SHIMMER_MIN_BAND_WIDTH, measuredWidth * SHIMMER_BAND_WIDTH_RATIO);

  useEffect(() => {
    if (reduceMotion) {
      translateX.setValue(0);
      return undefined;
    }

    translateX.setValue(-bandWidth);
    const loop = Animated.loop(
      Animated.timing(translateX, {
        toValue: measuredWidth + bandWidth,
        duration: SHIMMER_DURATION_MS,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [bandWidth, measuredWidth, reduceMotion, translateX]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0 && Math.abs(nextWidth - measuredWidth) > 2) {
      setMeasuredWidth(nextWidth);
    }
  };

  return (
    <View
      onLayout={handleLayout}
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.blockBase,
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.background.elevated,
        },
        style,
      ]}
    >
      {!reduceMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.shimmerBand,
            {
              width: bandWidth,
              backgroundColor: colors.border.strong,
              opacity: SHIMMER_HIGHLIGHT_OPACITY,
              transform: [{ translateX }],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export type SkeletonCardListProps = {
  /** Number of skeleton cards to render (defaults to 3). */
  count?: number;
  /** Includes a circular avatar placeholder on the left (e.g. Feed cards). */
  showAvatar?: boolean;
  /** Screen-reader announcement describing what is loading. */
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * Card-shaped skeleton list matching Feed, Notifications, and Activity History layouts:
 * optional avatar + title + two text lines.
 */
export function SkeletonCardList({
  count = 3,
  showAvatar = false,
  accessibilityLabel,
  testID,
}: SkeletonCardListProps): React.JSX.Element {
  const { colors } = useTheme();
  const themedStyles = useMemo(() => createThemedStyles(colors), [colors]);

  return (
    <View
      style={themedStyles.listStack}
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
    >
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={themedStyles.card}>
          <View style={themedStyles.cardHeaderRow}>
            {showAvatar ? (
              <SkeletonBlock width={40} height={40} borderRadius={radius.full} />
            ) : null}
            <View style={themedStyles.titleStack}>
              <SkeletonBlock width="62%" height={14} borderRadius={radius.sm} />
              <SkeletonBlock width="38%" height={11} borderRadius={radius.sm} />
            </View>
          </View>
          <SkeletonBlock width="94%" height={13} borderRadius={radius.sm} />
          <SkeletonBlock width="74%" height={13} borderRadius={radius.sm} />
        </View>
      ))}
    </View>
  );
}

export type ProfileSkeletonProps = {
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * Full-screen layout-matched skeleton for `P-15` Mi Perfil:
 * identity header + XP progress card + 2x2 metrics grid.
 */
export function ProfileSkeleton({
  accessibilityLabel,
  testID,
}: ProfileSkeletonProps): React.JSX.Element {
  const { colors } = useTheme();
  const themedStyles = useMemo(() => createThemedStyles(colors), [colors]);

  return (
    <View
      style={themedStyles.profileStack}
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
    >
      <SkeletonBlock width="42%" height={24} borderRadius={radius.sm} />

      <View style={themedStyles.card}>
        <View style={themedStyles.cardHeaderRow}>
          <SkeletonBlock width={64} height={64} borderRadius={radius.full} />
          <View style={themedStyles.titleStack}>
            <SkeletonBlock width="68%" height={18} borderRadius={radius.sm} />
            <SkeletonBlock width="44%" height={13} borderRadius={radius.sm} />
            <SkeletonBlock width="52%" height={12} borderRadius={radius.sm} />
          </View>
        </View>
        <SkeletonBlock width="90%" height={13} borderRadius={radius.sm} />
        <SkeletonBlock width="70%" height={13} borderRadius={radius.sm} />
      </View>

      <View style={themedStyles.card}>
        <SkeletonBlock width="48%" height={16} borderRadius={radius.sm} />
        <SkeletonBlock width="100%" height={10} borderRadius={radius.full} />
        <View style={themedStyles.metricGrid}>
          <SkeletonBlock width="47%" height={56} borderRadius={radius.sm} />
          <SkeletonBlock width="47%" height={56} borderRadius={radius.sm} />
        </View>
      </View>

      <View style={themedStyles.card}>
        <SkeletonBlock width="54%" height={16} borderRadius={radius.sm} />
        <View style={themedStyles.metricGrid}>
          <SkeletonBlock width="47%" height={52} borderRadius={radius.sm} />
          <SkeletonBlock width="47%" height={52} borderRadius={radius.sm} />
          <SkeletonBlock width="47%" height={52} borderRadius={radius.sm} />
          <SkeletonBlock width="47%" height={52} borderRadius={radius.sm} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  blockBase: {
    overflow: 'hidden',
  },
  shimmerBand: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
});

function createThemedStyles(colors: ColorPalette) {
  return StyleSheet.create({
    listStack: {
      gap: spacing.md,
    },
    profileStack: {
      padding: spacing.lg,
      gap: spacing.lg,
    },
    card: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.surface,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    titleStack: {
      flex: 1,
      gap: spacing.xs,
    },
    metricGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
  });
}
