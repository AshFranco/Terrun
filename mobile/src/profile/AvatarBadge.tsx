import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { typography, useTheme, type ColorPalette } from '@/theme';

export type AvatarBadgeProps = {
  photoUrl: string | null;
  displayName: string;
  size?: number;
  testID?: string;
};

export function extractInitials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return 'TR';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function isSafeAvatarUrl(photoUrl: string | null): photoUrl is string {
  if (!photoUrl) {
    return false;
  }
  try {
    const parsed = new URL(photoUrl);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function AvatarBadge({
  photoUrl,
  displayName,
  size = 80,
  testID,
}: AvatarBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, size), [colors, size]);

  if (isSafeAvatarUrl(photoUrl)) {
    return (
      <Image
        testID={testID ? `${testID}-image` : undefined}
        source={{ uri: photoUrl }}
        accessibilityLabel={displayName}
        style={styles.image}
      />
    );
  }

  return (
    <View testID={testID ? `${testID}-initials` : undefined} style={styles.placeholder}>
      <Text style={styles.initials}>{extractInitials(displayName)}</Text>
    </View>
  );
}

function createStyles(colors: ColorPalette, size: number) {
  return StyleSheet.create({
    image: {
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 2,
      borderColor: colors.brand.primary,
      backgroundColor: colors.background.elevated,
    },
    placeholder: {
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 2,
      borderColor: colors.brand.primary,
      backgroundColor: colors.background.elevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initials: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
  });
}
