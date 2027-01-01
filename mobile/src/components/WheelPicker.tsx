import React, { useEffect, useMemo, useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { opacity, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const ITEM_HEIGHT = 40;
const ITEMS_AROUND = 2;

export type WheelProps = {
  label: string;
  /** Visible text of every position, in order. */
  items: readonly string[];
  index: number;
  onChange: (index: number) => void;
  testID?: string;
};

/** Column that turns until the chosen value is in the middle. Screen readers adjust it by steps. */
function Wheel({ label, items, index, onChange, testID }: WheelProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollRef = useRef<ScrollView>(null);
  /** Position of the column, to move it only when the change does not come from the finger. */
  const shownIndex = useRef(index);

  useEffect(() => {
    if (shownIndex.current !== index) {
      shownIndex.current = index;
      scrollRef.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: true });
    }
  }, [index]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.min(
      items.length - 1,
      Math.max(0, Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT)),
    );
    if (next !== shownIndex.current) {
      shownIndex.current = next;
      onChange(next);
    }
  };

  const step = (delta: number) => {
    const next = index + delta;
    if (next >= 0 && next < items.length) {
      onChange(next);
    }
  };

  return (
    <View
      style={styles.column}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: items[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      testID={testID}
    >
      <ScrollView
        ref={scrollRef}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        contentOffset={{ x: 0, y: index * ITEM_HEIGHT }}
        onLayout={() =>
          scrollRef.current?.scrollTo({ y: shownIndex.current * ITEM_HEIGHT, animated: false })
        }
        onScroll={handleScroll}
        contentContainerStyle={styles.columnContent}
        testID={testID ? `${testID}-scroll` : undefined}
      >
        {items.map((item, position) => {
          const distance = Math.abs(position - index);
          return (
            <Text
              key={item}
              style={[
                styles.item,
                distance === 0 && styles.itemSelected,
                distance > 1 && styles.itemFar,
              ]}
              numberOfLines={1}
            >
              {item}
            </Text>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Columns side by side with a band that marks the chosen values. */
export function WheelPicker({ wheels }: { wheels: readonly WheelProps[] }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.picker}>
      <View style={styles.band} />
      {wheels.map((wheel) => (
        <Wheel key={wheel.label} {...wheel} />
      ))}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    picker: {
      flexDirection: 'row',
      gap: spacing.sm + 2,
      height: ITEM_HEIGHT * (ITEMS_AROUND * 2 + 1),
    },
    band: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: ITEM_HEIGHT * ITEMS_AROUND,
      height: ITEM_HEIGHT,
      borderRadius: radius.md - 2,
      backgroundColor: colors.background.elevated,
    },
    column: { flex: 1 },
    columnContent: { paddingVertical: ITEM_HEIGHT * ITEMS_AROUND },
    item: {
      ...typography.font.regular,
      ...typography.tabularNumbers,
      fontSize: 17,
      height: ITEM_HEIGHT,
      lineHeight: ITEM_HEIGHT,
      textAlign: 'center',
      color: colors.text.secondary,
    },
    itemSelected: { ...typography.font.bold, color: colors.text.primary },
    itemFar: { opacity: opacity.disabled },
  });
}
