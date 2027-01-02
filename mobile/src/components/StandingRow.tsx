import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { HexBadge } from './HexBadge';
import { Icon } from './Icon';
import type { IconName } from './iconPaths';

export const STANDING_BADGE_SIZE = 36;
const MARK_SIZE = 17;

export type StandingRowProps = {
  rank: number;
  handle: string;
  /** The runner of this phone. */
  isMe: boolean;
  value: string;
  detail?: string;
  /** Distinction of the runner next to the name, like the crown. */
  mark?: { icon: IconName; label: string; testID?: string };
  testID?: string;
};

/** One runner of a standings table. */
export function StandingRow({
  rank,
  handle,
  isMe,
  value,
  detail,
  mark,
  testID,
}: StandingRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const name = t(isMe ? 'standings.mine' : 'standings.runner', { rank, handle });
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={[name, mark?.label, detail, value].filter(Boolean).join('. ')}
      testID={testID}
    >
      <HexBadge size={STANDING_BADGE_SIZE} color={colors.border.strong}>
        <Text style={styles.initial}>{handle.charAt(0).toUpperCase()}</Text>
      </HexBadge>
      <View style={styles.texts}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {mark ? (
            <View testID={mark.testID}>
              <Icon name={mark.icon} size={MARK_SIZE} />
            </View>
          ) : null}
        </View>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 60,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border.subtle,
    },
    initial: { ...typography.scale.note, ...typography.font.bold, color: colors.text.primary },
    texts: { flex: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    name: {
      ...typography.scale.body,
      ...typography.font.bold,
      color: colors.text.primary,
      flexShrink: 1,
    },
    detail: { ...typography.scale.caption, color: colors.text.secondary },
    value: {
      ...typography.scale.bodySm,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
  });
}
