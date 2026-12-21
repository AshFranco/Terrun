import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { LeaderboardMetric, LeaderboardScope, NeighborhoodSummary } from '@/api';
import { t } from '@/i18n';
import {
  icon,
  layout,
  leaderboard,
  radius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
} from '@/theme';

import { isMetricAllowed, LEADERBOARD_METRICS } from './leaderboardSelection';
import { formatMetricLabel, formatMetricTabLabel } from './leaderboardText';

/** Segments are 36 pt; `hitSlop` adds 4 per side to reach the 44 pt minimum. */
const COMPACT_CONTROL_HEIGHT = layout.minTouchTargetSize - 2 * spacing.xs;

type SegmentedProps<T extends string> = {
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onChange: (option: T) => void;
  testID: string;
  /** Fixed-width segments for the Global | Barrio control next to the title. */
  compact?: boolean;
};

/**
 * A segmented control: one choice of a few (scope, period). P-23 v2: the selected segment is the
 * card surface with a `text.primary` border and bold text. No fill and no cyan: the only cyan
 * on the screen is the «Tu puesto» card (brand manual p. 16).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  label,
  onChange,
  testID,
  compact = false,
}: SegmentedProps<T>): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.segmented} accessibilityRole="tablist" testID={testID}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            hitSlop={spacing.xs}
            onPress={() => onChange(option)}
            style={[
              styles.segment,
              compact ? styles.segmentCompact : styles.segmentFlexible,
              selected ? styles.segmentSelected : undefined,
            ]}
            testID={`${testID}-${option}`}
          >
            <Text style={[styles.segmentText, selected ? styles.selectedText : undefined]}>
              {label(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type MetricTabsProps = {
  scope: LeaderboardScope;
  value: LeaderboardMetric;
  onChange: (metric: LeaderboardMetric) => void;
};

/**
 * P-23 v2 metric tabs: short text labels, always visible (no scroll), the selected one bold and
 * underlined. With a neighborhood only the two zone metrics are there (distance and XP are
 * hidden, not disabled). Screen readers get the full metric name.
 */
export function MetricTabs({ scope, value, onChange }: MetricTabsProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const metrics = LEADERBOARD_METRICS.filter((metric) => isMetricAllowed(scope, metric));

  return (
    <View style={styles.tabs} accessibilityRole="tablist" testID="ranking-metric-tabs">
      {metrics.map((metric) => {
        const selected = metric === value;
        return (
          <Pressable
            key={metric}
            accessibilityRole="tab"
            accessibilityLabel={formatMetricLabel(metric)}
            accessibilityState={{ selected }}
            onPress={() => onChange(metric)}
            style={styles.tab}
            testID={`ranking-metric-${metric}`}
          >
            <View>
              <Text
                style={[styles.tabText, selected ? styles.selectedTabText : undefined]}
                numberOfLines={1}
              >
                {formatMetricTabLabel(metric)}
              </Text>
              <View
                style={[styles.indicator, selected ? styles.indicatorSelected : undefined]}
                testID={selected ? 'ranking-metric-indicator' : undefined}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

type NeighborhoodPickerProps = {
  neighborhoods: readonly NeighborhoodSummary[];
  selectedId: string | null;
  expanded: boolean;
  onToggle: () => void;
  onSelect: (id: string) => void;
};

/** The neighborhood field: opens an inline list of the 6 neighborhoods, sorted by name. */
export function NeighborhoodPicker({
  neighborhoods,
  selectedId,
  expanded,
  onToggle,
  onSelect,
}: NeighborhoodPickerProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const selected = neighborhoods.find((item) => item.id === selectedId);
  const name = selected?.name ?? '';

  return (
    <View style={styles.pickerBlock}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('ranking.accessibility.neighborhoodPicker', { name })}
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={styles.field}
        testID="ranking-neighborhood-field"
      >
        <View style={styles.fieldTexts}>
          <Text style={styles.fieldLabel}>{t('ranking.neighborhood.label')}</Text>
          <Text style={styles.fieldValue} testID="ranking-neighborhood-value">
            {name}
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={icon.size}
          color={colors.text.primary}
        />
      </Pressable>
      {expanded ? (
        <View style={styles.options} testID="ranking-neighborhood-options">
          {neighborhoods.map((item) => {
            const isSelected = item.id === selectedId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => onSelect(item.id)}
                style={styles.option}
                testID={`ranking-neighborhood-option-${item.slug}`}
              >
                <Text style={[styles.optionText, isSelected ? styles.optionTextSelected : null]}>
                  {item.name}
                </Text>
                {isSelected ? (
                  <Ionicons name="checkmark" size={icon.size} color={colors.text.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    segmented: {
      flexDirection: 'row',
      minHeight: layout.minTouchTargetSize,
      padding: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: colors.background.elevated,
    },
    segment: {
      minHeight: COMPACT_CONTROL_HEIGHT,
      borderRadius: radius.sm,
      borderWidth: leaderboard.selectionBorderWidth,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentFlexible: {
      flex: 1,
    },
    segmentCompact: {
      width: leaderboard.scopeSegmentWidth,
    },
    segmentSelected: {
      backgroundColor: colors.background.surface,
      borderColor: colors.text.primary,
    },
    segmentText: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
    selectedText: {
      ...typography.font.bold,
      color: colors.text.primary,
    },
    tabs: {
      flexDirection: 'row',
      gap: spacing.xs,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.subtle,
    },
    tab: {
      minHeight: layout.minTouchTargetSize,
      minWidth: layout.minTouchTargetSize,
      flexShrink: 1,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    tabText: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
    selectedTabText: {
      ...typography.font.bold,
      color: colors.text.primary,
    },
    indicator: {
      height: leaderboard.tabIndicatorHeight,
      marginTop: spacing.sm,
      borderRadius: leaderboard.tabIndicatorHeight / 2,
    },
    indicatorSelected: {
      backgroundColor: colors.text.primary,
    },
    pickerBlock: {
      gap: spacing.xs,
    },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
    },
    fieldTexts: {
      flex: 1,
    },
    fieldLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    fieldValue: {
      ...typography.scale.body,
      color: colors.text.primary,
    },
    options: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.surface,
      overflow: 'hidden',
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
    },
    optionText: {
      ...typography.scale.body,
      color: colors.text.primary,
    },
    optionTextSelected: {
      ...typography.font.bold,
    },
  });
}
