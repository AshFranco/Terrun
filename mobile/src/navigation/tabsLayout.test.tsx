import { render } from '@testing-library/react-native';
import React from 'react';

import { darkColors, layout } from '@/theme';

import TabsLayout from '../../app/(tabs)/_layout';

const mockUseSafeAreaInsets = jest.fn(() => ({ top: 0, right: 0, bottom: 0, left: 0 }));
const capturedScreenOptions: { current: Record<string, unknown> | null } = { current: null };
const capturedScreens: Array<{ name: string; options: Record<string, unknown> }> = [];

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockUseSafeAreaInsets(),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

jest.mock('expo-router', () => {
  function Tabs({
    screenOptions,
    children,
  }: {
    screenOptions: Record<string, unknown>;
    children?: React.ReactNode;
  }) {
    capturedScreenOptions.current = screenOptions;
    return <>{children}</>;
  }
  Tabs.Screen = ({ name, options }: { name: string; options: Record<string, unknown> }) => {
    capturedScreens.push({ name, options });
    return null;
  };
  return { Tabs };
});

describe('TabsLayout (CTZ-08, DEF-001)', () => {
  beforeEach(() => {
    capturedScreenOptions.current = null;
    capturedScreens.length = 0;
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

  it('shows Mapa, Muro, Grabar, and Perfil, hides Clubes, and uses neutral active tint', () => {
    mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 });

    render(<TabsLayout />);

    expect(capturedScreenOptions.current?.tabBarActiveTintColor).toBe(darkColors.text.primary);
    expect(capturedScreenOptions.current?.tabBarActiveTintColor).not.toBe(darkColors.brand.primary);

    const visibleTabs = capturedScreens.filter((screen) => screen.options.href !== null);
    expect(visibleTabs.map((screen) => screen.name)).toEqual(['map', 'feed', 'record', 'profile']);
    expect(visibleTabs.map((screen) => screen.options.title)).toEqual([
      'Mapa',
      'Muro',
      'Grabar',
      'Perfil',
    ]);

    const recordTab = visibleTabs.find((screen) => screen.name === 'record');
    expect(recordTab?.options.tabBarAccessibilityLabel).toBe('Pestaña para grabar actividad');

    const clubsTab = capturedScreens.find((screen) => screen.name === 'clubs');
    expect(clubsTab?.options.href).toBeNull();
  });
});
