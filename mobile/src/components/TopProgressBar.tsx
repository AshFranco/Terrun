import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { motion, useTheme } from '@/theme';

import { useReduceMotion } from './useReduceMotion';

/** Standard height of the thin top loading bar (3 px). */
export const TOP_PROGRESS_BAR_HEIGHT = 3;

const ADVANCE_TARGET_RATIO = 0.82;
const ADVANCE_DURATION_MS = 900;

export type TopProgressBarProps = {
  /** Whether a background load or refresh is currently in progress. */
  visible: boolean;
  testID?: string;
};

/**
 * Thin 3 px progress bar pinned to the top edge of a screen (`motion.fast` / `motion.base`),
 * advancing smoothly while queries load and completing cleanly when done (interruptible motion).
 */
export function TopProgressBar({ visible, testID }: TopProgressBarProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [rendered, setRendered] = useState(visible);

  const progress = useRef(new Animated.Value(visible ? 0.25 : 0)).current;
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);

      if (reduceMotion) {
        opacity.setValue(1);
        progress.setValue(ADVANCE_TARGET_RATIO);
        return undefined;
      }

      progress.setValue(0.15);
      opacity.setValue(1);

      const advance = Animated.timing(progress, {
        toValue: ADVANCE_TARGET_RATIO,
        duration: ADVANCE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
      advance.start();

      return () => {
        advance.stop();
      };
    }

    if (!rendered) {
      return undefined;
    }

    if (reduceMotion) {
      setRendered(false);
      return undefined;
    }

    const complete = Animated.sequence([
      Animated.timing(progress, {
        toValue: 1,
        duration: motion.fast,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: motion.fast,
        easing: Easing.in(Easing.ease),
        useNativeDriver: false,
      }),
    ]);

    complete.start(({ finished }) => {
      if (finished) {
        setRendered(false);
      }
    });

    return () => {
      complete.stop();
    };
  }, [opacity, progress, reduceMotion, rendered, visible]);

  if (!rendered) {
    return null;
  }

  const widthInterpolation = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      pointerEvents="none"
      style={[styles.track, { backgroundColor: colors.border.subtle }]}
      testID={testID}
      accessibilityRole="progressbar"
    >
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: colors.brand.primary,
            width: widthInterpolation,
            opacity,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: TOP_PROGRESS_BAR_HEIGHT,
    width: '100%',
    overflow: 'hidden',
  },
  bar: {
    height: TOP_PROGRESS_BAR_HEIGHT,
  },
});
