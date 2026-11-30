import { useColorScheme } from 'react-native';

import { colorPalettes, type ColorPalette, type ColorSchemeName } from './tokens';

export type Theme = {
  scheme: ColorSchemeName;
  colors: ColorPalette;
};

/**
 * Dark is the primary scheme: anything other than an explicit light system setting gets dark.
 * `app.json` uses `userInterfaceStyle: "automatic"`, so the system setting reaches the app.
 */
export function resolveColorScheme(systemScheme: string | null | undefined): ColorSchemeName {
  return systemScheme === 'light' ? 'light' : 'dark';
}

export function useTheme(): Theme {
  const scheme = resolveColorScheme(useColorScheme());
  return { scheme, colors: colorPalettes[scheme] };
}
