import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { opacity, radius, space, useTheme, type ColorTokens } from '@/theme';

export type CardProps = {
  children: React.ReactNode;
  /** `raised` sits on top of another surface (a card inside a sheet, for example). */
  elevation?: 'surface' | 'raised';
  /** Makes the whole card a button; then `accessibilityLabel` is required. */
  onPress?: (event: GestureResponderEvent) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Card({
  children,
  elevation = 'surface',
  onPress,
  accessibilityLabel,
  style,
  testID,
}: CardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const cardStyle = [styles.base, styles[elevation], style];

  if (!onPress) {
    return (
      <View testID={testID} style={cardStyle}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

function createStyles(colors: ColorTokens) {
  return StyleSheet.create({
    base: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.default,
      padding: space[4],
      gap: space[2],
    },
    surface: { backgroundColor: colors.bg.surface },
    raised: { backgroundColor: colors.bg.raised },
    pressed: { opacity: opacity.pressed },
  });
}
