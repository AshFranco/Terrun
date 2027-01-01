import React from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { layout, opacity } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export type IconButtonProps = {
  icon: IconName;
  /** What a screen reader says: there is no visible text. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  testID?: string;
};

/** Icon without background, with the minimum touch target. */
export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
  color,
  testID,
}: IconButtonProps): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
      testID={testID}
    >
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: layout.minTouchTargetSize,
    height: layout.minTouchTargetSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: opacity.pressed },
  disabled: { opacity: opacity.disabled },
});
