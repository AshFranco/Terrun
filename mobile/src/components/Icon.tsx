import React from 'react';
import Svg, { Path } from 'react-native-svg';

import { icon, useTheme } from '@/theme';

import { ICON_PATHS, type IconName } from './iconPaths';

export type IconProps = {
  name: IconName;
  size?: number;
  /** Defaults to `text.primary`. */
  color?: string;
  strokeWidth?: number;
  testID?: string;
};

/** Decorative icon. The control or the text next to it says what it means to screen readers. */
export function Icon({
  name,
  size = icon.size,
  color,
  strokeWidth = icon.stroke,
  testID,
}: IconProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? colors.text.primary}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID ?? `icon-${name}`}
    >
      {ICON_PATHS[name].map((path) => (
        <Path key={path} d={path} />
      ))}
    </Svg>
  );
}
