import { useColorScheme } from 'react-native';

import { colorSchemes, type ColorSchemeName, type ColorTokens } from './tokens';

export type Theme = {
  scheme: ColorSchemeName;
  colors: ColorTokens;
};

/** Dark is the primary scheme: anything other than an explicit light system setting gets dark. */
export function resolveColorScheme(systemScheme: string | null | undefined): ColorSchemeName {
  return systemScheme === 'light' ? 'light' : 'dark';
}

export function useTheme(): Theme {
  const scheme = resolveColorScheme(useColorScheme());
  return { scheme, colors: colorSchemes[scheme] };
}
