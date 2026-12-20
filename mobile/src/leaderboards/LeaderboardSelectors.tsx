import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { LeaderboardMetric, LeaderboardScope, NeighborhoodSummary } from '@/api';
import { t } from '@/i18n';
import { icon, layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

import { isMetricAllowed, LEADERBOARD_METRICS } from './leaderboardSelection';
import { formatMetricLabel } from './leaderboardText';

/** Chips and segments are 36 pt; `hitSlop` adds 4 per side to reach the 44 pt minimum. */
const COMPACT_CONTROL_HEIGHT = layout.minTouchTargetSize - 2 * spacing.xs;

/** A chip cut at the edge fades into the background (32 pt) so it does not read as broken text. */
const FADE_WIDTH = spacing.xxl;

/** Below this many points of hidden content, an edge counts as reached. */
const EDGE_TOLERANCE = 1;

type SegmentedProps<T extends string> = {
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onChange: (option: T) => void;
  testID: string;
};

/**
 * A segmented control: one choice of a few (scope, period). The selection is neutral (inverted
 * text colors): cyan is kept for the runner's own row (one cyan per screen, brand manual p. 16).
 */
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
            <Text style={[styles.segmentText, selected ? styles.selectedText : undefined]}>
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

type ChipsScroll = { x: number; viewWidth: number; contentWidth: number };

/**
 * The metric chips scroll sideways; the selected one is scrolled into view, and a chip cut at
 * either edge fades into the background. With a neighborhood only the two zone metrics are
 * shown (distance and XP are hidden, not disabled) and a note says why.
 */
export function MetricChips({ scope, value, onChange }: MetricChipsProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollRef = useRef<ScrollView>(null);
  const chipX = useRef<Partial<Record<LeaderboardMetric, number>>>({});
  const [scroll, setScroll] = useState<ChipsScroll>({ x: 0, viewWidth: 0, contentWidth: 0 });
  const metrics = LEADERBOARD_METRICS.filter((metric) => isMetricAllowed(scope, metric));

  useEffect(() => {
    const x = chipX.current[value];
    if (x !== undefined) {
      scrollRef.current?.scrollTo?.({ x: Math.max(0, x - spacing.lg), animated: true });
    }
  }, [value]);

  const rememberX = (metric: LeaderboardMetric) => (event: LayoutChangeEvent) => {
    chipX.current[metric] = event.nativeEvent.layout.x;
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = event.nativeEvent.contentOffset.x;
    setScroll((current) => (current.x === x ? current : { ...current, x }));
  };

  const hiddenRight = scroll.contentWidth - scroll.viewWidth - scroll.x;
  const showLeftFade = scroll.viewWidth > 0 && scroll.x > EDGE_TOLERANCE;
  const showRightFade = scroll.viewWidth > 0 && hiddenRight > EDGE_TOLERANCE;

  return (
    <View style={styles.chipsBlock}>
      <View>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
          onLayout={(event) => {
            const viewWidth = event.nativeEvent.layout.width;
            setScroll((current) => ({ ...current, viewWidth }));
          }}
          onContentSizeChange={(contentWidth) =>
            setScroll((current) => ({ ...current, contentWidth }))
          }
          onScroll={onScroll}
          scrollEventThrottle={16}
          testID="ranking-metric-chips"
        >
          {metrics.map((metric) => {
            const selected = metric === value;
            return (
              <Pressable
                key={metric}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                hitSlop={spacing.xs}
                onLayout={rememberX(metric)}
                onPress={() => onChange(metric)}
                style={[styles.chip, selected ? styles.chipSelected : undefined]}
                testID={`ranking-metric-${metric}`}
              >
                <Text style={[styles.chipText, selected ? styles.selectedText : undefined]}>
                  {formatMetricLabel(metric)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {showLeftFade ? (
          <EdgeFade side="left" color={colors.background.primary} testID="ranking-fade-left" />
        ) : null}
        {showRightFade ? (
          <EdgeFade side="right" color={colors.background.primary} testID="ranking-fade-right" />
        ) : null}
      </View>
      {scope === 'neighborhood' ? (
        <Text style={styles.note} testID="ranking-metric-note">
          {t('ranking.metric.neighborhoodOnlyZones')}
        </Text>
      ) : null}
    </View>
  );
}

/** A gradient from transparent to the background color, laid over one edge of the chip row. */
function EdgeFade({
  side,
  color,
  testID,
}: {
  side: 'left' | 'right';
  color: string;
  testID: string;
}): React.JSX.Element {
  const id = `ranking-fade-${side}`;
  return (
    <View
      pointerEvents="none"
      style={[fadeStyles.fade, side === 'left' ? fadeStyles.left : fadeStyles.right]}
      testID={testID}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient
            id={id}
            x1={side === 'left' ? 1 : 0}
            y1={0}
            x2={side === 'left' ? 0 : 1}
            y2={0}
          >
            <Stop offset={0} stopColor={color} stopOpacity={0} />
            <Stop offset={1} stopColor={color} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const fadeStyles = StyleSheet.create({
  fade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: FADE_WIDTH,
  },
  left: { left: 0 },
  right: { right: 0 },
});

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
      backgroundColor: colors.text.primary,
    },
    segmentText: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
    selectedText: {
      color: colors.background.primary,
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
      backgroundColor: colors.text.primary,
      borderColor: colors.text.primary,
    },
    chipText: {
      ...typography.scale.label,
      color: colors.text.primary,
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
