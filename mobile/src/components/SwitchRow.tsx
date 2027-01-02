import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, useTheme, type ColorPalette } from '@/theme';

import type { IconName } from './iconPaths';
import { ListRow } from './ListGroup';

const TRACK = { width: 48, height: 28 } as const;
const THUMB = 20;

export type SwitchRowProps = {
  label: string;
  detail?: string;
  icon?: IconName;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
};

/** Row of a `ListGroup` that turns something on or off. The whole row is the switch. */
export function SwitchRow({
  label,
  detail,
  icon,
  value,
  onValueChange,
  disabled = false,
  testID,
}: SwitchRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <ListRow
      label={label}
      detail={detail}
      icon={icon}
      checked={value}
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      trailing={
        <View style={[styles.track, value && styles.trackOn]}>
          <View style={[styles.thumb, value && styles.thumbOn]} />
        </View>
      }
      testID={testID}
    />
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    track: {
      ...TRACK,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border.strong,
      paddingHorizontal: (TRACK.height - THUMB) / 2 - 1,
      justifyContent: 'center',
      alignItems: 'flex-start',
    },
    trackOn: {
      backgroundColor: colors.brand.primary,
      borderColor: colors.brand.primary,
      alignItems: 'flex-end',
    },
    thumb: {
      width: THUMB,
      height: THUMB,
      borderRadius: radius.full,
      backgroundColor: colors.text.secondary,
    },
    thumbOn: { backgroundColor: colors.brand.onPrimary },
  });
}
