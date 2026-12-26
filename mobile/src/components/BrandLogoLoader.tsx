import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { G, Polygon } from 'react-native-svg';

import { motion, useTheme } from '@/theme';

import { useReduceMotion } from './useReduceMotion';

/** Stroke-draw cycle duration (ms) for Terrun's 7th hexagon mark. */
export const LOGO_DRAW_DURATION_MS = 1200;

/**
 * Official Terrun "Seis de siete" isotype coordinates from
 * `docs/producto/marca/svg/terrun_isotipo_oscuro.svg` (`viewBox="0 0 172.80 178.33"`).
 */
const CONQUERED_CELLS: readonly string[] = [
  '23.00,45.03 11.50,25.11 -11.50,25.11 -23.00,45.03 -11.50,64.95 11.50,64.95',
  '-16.00,22.52 -27.50,2.60 -50.50,2.60 -62.00,22.52 -50.50,42.44 -27.50,42.44',
  '-16.00,-22.52 -27.50,-42.44 -50.50,-42.44 -62.00,-22.52 -50.50,-2.60 -27.50,-2.60',
  '23.00,-45.03 11.50,-64.95 -11.50,-64.95 -23.00,-45.03 -11.50,-25.11 11.50,-25.11',
  '23.00,0.00 11.50,-19.92 -11.50,-19.92 -23.00,-0.00 -11.50,19.92 11.50,19.92',
  '62.00,22.52 50.50,2.60 27.50,2.60 16.00,22.52 27.50,42.44 50.50,42.44',
];

const SEVENTH_HEX_POINTS =
  '58.50,-22.52 48.75,-39.40 29.25,-39.40 19.50,-22.52 29.25,-5.63 48.75,-5.63';

/** Exact perimeter of the 7th hexagon (6 sides of 19.50 SVG units). */
const SEVENTH_HEX_PERIMETER = 117;

const AnimatedPolygon = Animated.createAnimatedComponent(Polygon);

export type BrandLogoLoaderProps = {
  /** Rendered width/height of the logo container in pt (defaults to 72). */
  size?: number;
  testID?: string;
};

/**
 * Terrun SVG Logo Draw loader: draws the 7th cyan hexagon's stroke with `strokeDashoffset` in
 * 1.2 s, briefly fills it, and loops calmly while session bootstrap completes.
 * Respects OS Reduce Motion by showing the complete static mark.
 */
export function BrandLogoLoader({ size = 72, testID }: BrandLogoLoaderProps): React.JSX.Element {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();

  const strokeOffset = useRef(new Animated.Value(reduceMotion ? 0 : SEVENTH_HEX_PERIMETER)).current;
  const fillOpacity = useRef(new Animated.Value(reduceMotion ? 0.25 : 0)).current;
  const containerOpacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      containerOpacity.setValue(1);
      strokeOffset.setValue(0);
      fillOpacity.setValue(0.25);
      return undefined;
    }

    const fadeIn = Animated.timing(containerOpacity, {
      toValue: 1,
      duration: motion.base,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    });
    fadeIn.start();

    const drawCycle = Animated.loop(
      Animated.sequence([
        Animated.timing(strokeOffset, {
          toValue: 0,
          duration: LOGO_DRAW_DURATION_MS,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(fillOpacity, {
          toValue: 0.35,
          duration: motion.base,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.delay(motion.base),
        Animated.parallel([
          Animated.timing(fillOpacity, {
            toValue: 0,
            duration: motion.fast,
            useNativeDriver: false,
          }),
          Animated.timing(strokeOffset, {
            toValue: SEVENTH_HEX_PERIMETER,
            duration: motion.base,
            easing: Easing.in(Easing.ease),
            useNativeDriver: false,
          }),
        ]),
      ]),
    );
    drawCycle.start();

    return () => {
      fadeIn.stop();
      drawCycle.stop();
    };
  }, [containerOpacity, fillOpacity, reduceMotion, strokeOffset]);

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]} testID={testID}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} viewBox="0 0 172.80 178.33" accessible={false}>
          <G transform="translate(86.40 89.16)">
            <G fill={colors.text.primary}>
              {CONQUERED_CELLS.map((points, index) => (
                <Polygon key={index} points={points} />
              ))}
            </G>
            <AnimatedPolygon
              points={SEVENTH_HEX_POINTS}
              fill={colors.brand.primary}
              fillOpacity={fillOpacity}
              stroke={colors.brand.primary}
              strokeWidth={5}
              strokeLinejoin="round"
              strokeDasharray={`${SEVENTH_HEX_PERIMETER}`}
              strokeDashoffset={strokeOffset}
            />
          </G>
        </Svg>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
