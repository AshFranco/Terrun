import { render } from '@testing-library/react-native';
import React from 'react';

import { layout } from '@/theme';

import TabsLayout from '../../app/(tabs)/_layout';

const mockUseSafeAreaInsets = jest.fn(() => ({ top: 0, right: 0, bottom: 0, left: 0 }));
const capturedScreenOptions: { current: Record<string, unknown> | null } = { current: null };

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockUseSafeAreaInsets(),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

jest.mock('expo-router', () => {
  function Tabs({ screenOptions }: { screenOptions: Record<string, unknown> }) {
    capturedScreenOptions.current = screenOptions;
    return null;
  }
  Tabs.Screen = () => null;
  return { Tabs };
});

describe('TabsLayout bottom safe-area inset (CTZ-08, DEF-001)', () => {
  beforeEach(() => {
    capturedScreenOptions.current = null;
  });

  it('adds the bottom safe-area inset to tabBarStyle height and paddingBottom for 3-button Android navigation', () => {
    mockUseSafeAreaInsets.mockReturnValue({ top: 24, right: 0, bottom: 48, left: 0 });

    render(<TabsLayout />);

    expect(capturedScreenOptions.current?.tabBarStyle).toEqual(
      expect.objectContaining({
        height: layout.tabBarHeight + 48,
        paddingBottom: 48,
      }),
    );
  });

  it('keeps base tabBarHeight when there is no bottom inset', () => {
    mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 });

    render(<TabsLayout />);

    expect(capturedScreenOptions.current?.tabBarStyle).toEqual(
      expect.objectContaining({
        height: layout.tabBarHeight,
        paddingBottom: 0,
      }),
    );
  });
});
