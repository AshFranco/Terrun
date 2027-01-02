import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { Icon } from './Icon';
import type { IconName } from './iconPaths';

const ROW_ICON = 20;
const CHEVRON = 17;

/** Small title above a group of rows. */
export function SectionTitle({ children }: { children: string }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Text style={styles.sectionTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Rows with one background and thin lines between them. */
export function ListGroup({
  children,
  variant = 'surface',
  startsWithLine = false,
  testID,
}: {
  children: React.ReactNode;
  /** For the rows of a `FlatList`, which are one group each. */
  startsWithLine?: boolean;
  /** `plain` is for the choices of a sheet: only the lines. */
  variant?: 'surface' | 'inset' | 'plain';
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const rows = React.Children.toArray(children);
  return (
    <View style={[styles.group, styles[variant]]} testID={testID}>
      {rows.map((row, index) => (
        <View key={index}>
          {index > 0 || startsWithLine ? (
            <View style={[styles.line, variant === 'plain' && styles.linePlain]} />
          ) : null}
          {row}
        </View>
      ))}
    </View>
  );
}

export type ListRowProps = {
  label: string;
  icon?: IconName;
  /** Current value, on the right. */
  value?: string;
  /** Second line under the label. */
  detail?: string;
  /** Replaces the value and the arrow: a switch, a number. `null` leaves the row without arrow. */
  trailing?: React.ReactNode;
  tone?: 'default' | 'danger';
  /** The row is one option of several: `true` shows the check, `false` leaves it empty. */
  selected?: boolean;
  /** The row turns something on or off (`SwitchRow`). */
  checked?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

export function ListRow({
  label,
  icon,
  value,
  detail,
  trailing,
  tone = 'default',
  selected,
  checked,
  onPress,
  disabled = false,
  accessibilityLabel,
  testID,
}: ListRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDanger = tone === 'danger';
  const isOption = selected !== undefined;
  const check = selected ? (
    <Icon name="check" size={ROW_ICON} color={colors.brand.primary} />
  ) : null;
  const content = (
    <>
      {icon ? (
        <Icon
          name={icon}
          size={ROW_ICON}
          color={isDanger ? colors.danger : colors.text.secondary}
        />
      ) : null}
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, isDanger && styles.rowLabelDanger]}>{label}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      {trailing !== undefined ? (
        trailing
      ) : (
        <>
          {value ? (
            <Text
              style={styles.rowValue}
              numberOfLines={1}
              testID={testID ? `${testID}-value` : undefined}
            >
              {value}
            </Text>
          ) : null}
          {isOption ? (
            check
          ) : onPress && !isDanger ? (
            <Icon name="chevron-right" size={CHEVRON} color={colors.text.secondary} />
          ) : null}
        </>
      )}
    </>
  );

  if (!onPress) {
    return (
      <View style={styles.row} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={checked !== undefined ? 'switch' : isOption ? 'radio' : 'button'}
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}: ${value}` : label)}
      accessibilityState={{ disabled, selected, checked }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    sectionTitle: {
      ...typography.scale.label,
      ...typography.font.bold,
      color: colors.text.secondary,
      marginHorizontal: spacing.xs,
    },
    group: { borderRadius: radius.tile, overflow: 'hidden' },
    surface: { backgroundColor: colors.background.surface },
    inset: { backgroundColor: colors.background.primary },
    // The rows line up with the title of the sheet, not their touch area.
    plain: { marginHorizontal: -(spacing.md + 2) },
    line: { height: 1, backgroundColor: colors.border.subtle },
    linePlain: { marginHorizontal: spacing.md + 2 },
    row: {
      minHeight: layout.minTouchTargetSize + spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.sm,
    },
    rowPressed: { backgroundColor: colors.background.elevated },
    rowText: { flexGrow: 1, flexShrink: 1 },
    rowLabel: { ...typography.scale.bodyLg, color: colors.text.primary },
    rowLabelDanger: { color: colors.danger },
    rowDetail: { ...typography.scale.note, color: colors.text.secondary },
    rowValue: {
      ...typography.scale.bodyLg,
      color: colors.text.secondary,
      flexShrink: 1,
      maxWidth: '55%',
      textAlign: 'right',
    },
  });
}
