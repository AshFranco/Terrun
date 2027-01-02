import React, { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Polygon } from 'react-native-svg';

import { HexBadge, hexBadgeHeight } from '@/components';
import { typography, useTheme } from '@/theme';

/** Hexagon of the photo, in the same box as `HexBadge` and inside its border. */
const PHOTO_BOX = { width: 112, height: 100 } as const;
const PHOTO_HEXAGON = '104,50 80,91.6 32,91.6 8,50 32,8.4 80,8.4';
const BORDER = 3;
/** Letter size for an avatar of 96 dp; it grows with the avatar. */
const LETTER_RATIO = 0.32;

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
  const first = parts[0]![0] ?? '';
  return (
    parts.length === 1 ? first : `${first}${parts[parts.length - 1]![0] ?? ''}`
  ).toUpperCase();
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

/** Photo or initials of a runner inside a hexagon. */
export function AvatarBadge({
  photoUrl,
  displayName,
  size = 96,
  testID,
}: AvatarBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const clipId = useId();

  if (isSafeAvatarUrl(photoUrl)) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={displayName}
        testID={testID ? `${testID}-image` : undefined}
      >
        <HexBadge size={size} color={colors.progress} strokeWidth={BORDER}>
          <Svg
            width={size}
            height={hexBadgeHeight(size)}
            viewBox={`0 0 ${PHOTO_BOX.width} ${PHOTO_BOX.height}`}
          >
            <Defs>
              <ClipPath id={clipId}>
                <Polygon points={PHOTO_HEXAGON} />
              </ClipPath>
            </Defs>
            <SvgImage
              href={{ uri: photoUrl }}
              width={PHOTO_BOX.width}
              height={PHOTO_BOX.height}
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${clipId})`}
            />
          </Svg>
        </HexBadge>
      </View>
    );
  }

  return (
    <HexBadge
      size={size}
      color={colors.progress}
      strokeWidth={BORDER}
      testID={testID ? `${testID}-initials` : undefined}
    >
      <Text
        style={[
          styles.initials,
          { fontSize: Math.round(size * LETTER_RATIO), color: colors.text.primary },
        ]}
        allowFontScaling={false}
      >
        {extractInitials(displayName)}
      </Text>
    </HexBadge>
  );
}

const styles = StyleSheet.create({ initials: typography.font.bold });
