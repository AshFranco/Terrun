import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radius, spacing, useTheme, type ColorPalette } from '@/theme';

/** Press feedback that does not depend on color: the card shrinks slightly. */
const PRESSED_SCALE = 0.98;

type CardBaseProps = {
  children: React.ReactNode;
  /** `raised` sits on top of another surface (a card inside a sheet, for example). */
  elevation?: 'surface' | 'raised';
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** A pressable card is a button, so it must say what it opens (`docs/04-ESTANDARES-DESARROLLO.md` §5). */
export type CardProps = CardBaseProps &
  (
    | { onPress?: undefined; accessibilityLabel?: undefined }
    | { onPress: (event: GestureResponderEvent) => void; accessibilityLabel: string }
  );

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

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    base: {
      borderRadius: radius.tile,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    surface: { backgroundColor: colors.background.surface },
    raised: { backgroundColor: colors.background.elevated },
    pressed: { transform: [{ scale: PRESSED_SCALE }] },
  });
}
