import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import type { LeaderboardMetric, LeaderboardScope, NeighborhoodSummary } from '@/api';
import { t } from '@/i18n';
import {
  icon,
  layout,
  opacity,
  radius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
} from '@/theme';

import { isMetricAllowed, LEADERBOARD_METRICS } from './leaderboardSelection';
import { formatMetricLabel } from './leaderboardText';

/** Chips and segments are 36 pt; `hitSlop` adds 4 per side to reach the 44 pt minimum. */
const COMPACT_CONTROL_HEIGHT = layout.minTouchTargetSize - 2 * spacing.xs;

type SegmentedProps<T extends string> = {
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onChange: (option: T) => void;
  testID: string;
};

/** A segmented control: one choice of a few (scope, period). */
export function SegmentedControl<T extends string>({
  options,
  value,
  label,
  onChange,
  testID,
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
            style={[styles.segment, selected ? styles.segmentSelected : undefined]}
            testID={`${testID}-${option}`}
          >
            <Text style={[styles.segmentText, selected ? styles.onPrimaryText : undefined]}>
              {label(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type MetricChipsProps = {
  scope: LeaderboardScope;
  value: LeaderboardMetric;
  onChange: (metric: LeaderboardMetric) => void;
};

/**
 * The metric chips scroll sideways; the selected one is scrolled into view. With a neighborhood,
 * distance and XP are disabled: dashed border, dimmed text and a note, not color alone.
 */
export function MetricChips({ scope, value, onChange }: MetricChipsProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollRef = useRef<ScrollView>(null);
  const chipX = useRef<Partial<Record<LeaderboardMetric, number>>>({});

  useEffect(() => {
    const x = chipX.current[value];
    if (x !== undefined) {
      scrollRef.current?.scrollTo?.({ x: Math.max(0, x - spacing.lg), animated: true });
    }
  }, [value]);

  const rememberX = (metric: LeaderboardMetric) => (event: LayoutChangeEvent) => {
    chipX.current[metric] = event.nativeEvent.layout.x;
  };

  return (
    <View style={styles.chipsBlock}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        testID="ranking-metric-chips"
      >
        {LEADERBOARD_METRICS.map((metric) => {
          const allowed = isMetricAllowed(scope, metric);
          const selected = allowed && metric === value;
          return (
            <Pressable
              key={metric}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: !allowed }}
              disabled={!allowed}
              hitSlop={spacing.xs}
              onLayout={rememberX(metric)}
              onPress={() => onChange(metric)}
              style={[
                styles.chip,
                selected ? styles.chipSelected : undefined,
                allowed ? undefined : styles.chipDisabled,
              ]}
              testID={`ranking-metric-${metric}`}
            >
              <Text
                style={[
                  styles.chipText,
                  selected ? styles.onPrimaryText : undefined,
                  allowed ? undefined : styles.chipTextDisabled,
                ]}
              >
                {formatMetricLabel(metric)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {scope === 'neighborhood' ? (
        <Text style={styles.note} testID="ranking-metric-note">
          {t('ranking.metric.neighborhoodOnlyZones')}
        </Text>
      ) : null}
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
      flex: 1,
      minHeight: COMPACT_CONTROL_HEIGHT,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentSelected: {
      backgroundColor: colors.brand.primary,
    },
    segmentText: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
    onPrimaryText: {
      color: colors.brand.onPrimary,
    },
    chipsBlock: {
      gap: spacing.sm,
    },
    chipsRow: {
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    chip: {
      minHeight: COMPACT_CONTROL_HEIGHT,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border.strong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipSelected: {
      backgroundColor: colors.brand.primary,
      borderColor: colors.brand.primary,
    },
    chipDisabled: {
      borderColor: colors.border.subtle,
      borderStyle: 'dashed',
    },
    chipText: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    chipTextDisabled: {
      color: colors.text.secondary,
      opacity: opacity.disabled,
    },
    note: {
      ...typography.scale.caption,
      color: colors.text.secondary,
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
