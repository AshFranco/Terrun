import React from 'react';
import { View, type DimensionValue } from 'react-native';

import { radius, useTheme } from '@/theme';

export type SkeletonProps = {
  width?: DimensionValue;
  height: number;
  borderRadius?: number;
};

/** Gray block with the shape of what is loading. The screen announces the loading itself. */
export function Skeleton({
  width = '100%',
  height,
  borderRadius = radius.sm,
}: SkeletonProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      style={{ width, height, borderRadius, backgroundColor: colors.background.elevated }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
