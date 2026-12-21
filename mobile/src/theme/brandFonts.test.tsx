import { render, screen } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import React from 'react';

import RootLayout from '../../app/_layout';

import { brandFontSources, typography } from '@/theme';

jest.mock('expo-font', () => ({ useFonts: jest.fn() }));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  const Stack = (): React.JSX.Element => <MockText>app-stack</MockText>;
  Stack.Screen = (): null => null;
  return { Stack };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/navigation', () => ({
  AuthNavigationGate: ({ children }: { children: React.ReactNode }) => children,
}));

const mockedUseFonts = useFonts as jest.MockedFunction<typeof useFonts>;

describe('brand fonts (D-67)', () => {
  it('loads exactly the four Saira families the tokens name', () => {
    expect(Object.keys(brandFontSources).sort()).toEqual(
      Object.values(typography.fontFamily).sort(),
    );
  });

  it('keeps the splash screen and renders nothing while the fonts load', () => {
    mockedUseFonts.mockReturnValue([false, null]);
    render(<RootLayout />);

    expect(screen.queryByText('app-stack')).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
    expect(mockedUseFonts).toHaveBeenCalledWith(brandFontSources);
  });

  it('hides the splash screen and renders the app once the fonts load', () => {
    mockedUseFonts.mockReturnValue([true, null]);
    render(<RootLayout />);

    expect(screen.getByText('app-stack')).toBeTruthy();
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it('still opens the app with the system font when loading fails', () => {
    mockedUseFonts.mockReturnValue([false, new Error('font file missing')]);
    render(<RootLayout />);

    expect(screen.getByText('app-stack')).toBeTruthy();
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });
});
