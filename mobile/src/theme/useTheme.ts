import { useColorScheme } from 'react-native';

import { colorPalettes, type ColorPalette, type ColorSchemeName } from './tokens';

export type Theme = {
  scheme: ColorSchemeName;
  colors: ColorPalette;
};

/**
 * Stays false until the root and tab layouts (shared files) use `useTheme()` and the status bar
 * follows the scheme. Until then a phone in light mode would mix light screens with dark bars,
 * so every component keeps the dark palette, as the app did before CTZ-10.
 */
export const followSystemScheme = false;

/** Dark is the primary scheme: anything other than an explicit light system setting gets dark. */
export function resolveColorScheme(
  systemScheme: string | null | undefined,
  followSystem: boolean = followSystemScheme,
): ColorSchemeName {
  return followSystem && systemScheme === 'light' ? 'light' : 'dark';
}

export function useTheme(): Theme {
  const scheme = resolveColorScheme(useColorScheme());
  return { scheme, colors: colorPalettes[scheme] };
}
