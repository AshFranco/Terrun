/**
 * Design tokens for the mobile app (CTZ-10, `docs/DECISIONES.md` D-48).
 * Screens never use raw colors, font sizes or spacing values (`docs/04-ESTANDARES-DESARROLLO.md` §5):
 * everything comes from here, usually through `useTheme()`.
 *
 * Dark is the primary scheme; light is the alternative. Every text pair meets WCAG AA
 * (checked in `tokens.test.ts`).
 */

export type ColorSchemeName = 'dark' | 'light';

export type ColorTokens = {
  bg: { base: string; surface: string; raised: string };
  text: { primary: string; secondary: string };
  brand: { accent: string; onAccent: string };
  border: { default: string; strong: string };
  territory: { own: string; other: string; free: string; progress: string };
  route: { line: string; casing: string };
};

const darkColors: ColorTokens = {
  bg: { base: '#0B0D12', surface: '#151A24', raised: '#252A38' },
  text: { primary: '#DDE3EE', secondary: '#9AA3B5' },
  // onAccent: white on #19C6FF is 1.99:1 and fails AA, so text on the accent is dark.
  brand: { accent: '#19C6FF', onAccent: '#0B0D12' },
  // strong: borders that must be seen (text fields), WCAG 1.4.11 needs 3:1; default is decorative.
  border: { default: '#2C3345', strong: '#9AA3B5' },
  territory: { own: '#3FBF6F', other: '#A08CF5', free: '#6B7794', progress: '#DDE3EE' },
  route: { line: '#19C6FF', casing: '#0B0D12' },
};

const lightColors: ColorTokens = {
  bg: { base: '#F2F4F8', surface: '#FFFFFF', raised: '#E4E8F0' },
  text: { primary: '#0B0D12', secondary: '#566073' },
  brand: { accent: '#00709E', onAccent: '#FFFFFF' },
  border: { default: '#D5DBE6', strong: '#566073' },
  territory: { own: '#1E8F4A', other: '#5B4BD6', free: '#8590A8', progress: '#0B0D12' },
  route: { line: '#0A8FC4', casing: '#F2F4F8' },
};

export const colorSchemes: Readonly<Record<ColorSchemeName, ColorTokens>> = {
  dark: darkColors,
  light: lightColors,
};

/**
 * Saira is the only typeface (400–900). The family names match `@expo-google-fonts/saira`.
 * `brandFontEnabled` stays false until the fonts are loaded with expo-font in the root layout
 * (a shared file, changed in its own PR); until then text uses the system font with the same
 * sizes and weights, so nothing logs "unrecognized font family".
 */
export const brandFontEnabled = false;

export const fontFamily = {
  regular: 'Saira_400Regular',
  medium: 'Saira_500Medium',
  semibold: 'Saira_600SemiBold',
  bold: 'Saira_700Bold',
  extrabold: 'Saira_800ExtraBold',
  black: 'Saira_900Black',
} as const;

type FontWeightName = keyof typeof fontFamily;

const fontWeightValue: Readonly<Record<FontWeightName, TextStyleToken['fontWeight']>> = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
};

export type TextStyleToken = {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700' | '800' | '900';
  fontFamily?: string;
  letterSpacing?: number;
};

function textStyle(weight: FontWeightName, fontSize: number, lineHeight: number): TextStyleToken {
  return {
    fontSize,
    lineHeight,
    fontWeight: fontWeightValue[weight],
    ...(brandFontEnabled ? { fontFamily: fontFamily[weight] } : {}),
  };
}

/** Sizes in pt/dp. Caption (11) is the absolute minimum text size. */
export const textStyles = {
  display: textStyle('extrabold', 34, 36),
  titleLg: textStyle('bold', 22, 26),
  titleMd: textStyle('bold', 16, 20),
  body: textStyle('regular', 14, 21),
  label: textStyle('medium', 13, 16),
  caption: textStyle('regular', 11, 15),
} as const;

/** Uppercase labels get +0.08 em of tracking; everything else keeps 0. */
export function uppercaseTracking(fontSize: number): number {
  return Math.round(fontSize * 0.08 * 100) / 100;
}

/** Spread into any style that shows numbers (pace, distance, time) so digits line up. */
export const tabularNumbers = { fontVariant: ['tabular-nums'] } as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 20, full: 999 } as const;

/** Durations in ms. */
export const motion = { fast: 160, base: 280, slow: 600 } as const;

export const opacity = {
  fillTerritory: 0.24,
  strokeTerritory: 0.9,
  disabled: 0.4,
  pressed: 0.8,
} as const;

export const size = { touchMin: 44 } as const;

/** Tabler Icons: 24 grid, stroke 2. */
export const icon = { sizeMd: 24, stroke: 2 } as const;

/**
 * @deprecated Pre-CTZ-10 names, kept so the root and tab layouts (shared files) keep compiling
 * with the new dark palette. Migrate them to `useTheme()` and delete this block.
 */
export const colors = {
  background: {
    primary: darkColors.bg.base,
    surface: darkColors.bg.surface,
    elevated: darkColors.bg.raised,
  },
  text: {
    primary: darkColors.text.primary,
    secondary: darkColors.text.secondary,
    muted: darkColors.text.secondary,
  },
  brand: { primary: darkColors.brand.accent, accent: darkColors.brand.accent },
  border: { subtle: darkColors.border.default },
} as const;

/** @deprecated Use `textStyles`. Kept for the tab layout until it migrates. */
export const typography = {
  size: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700' },
  lineHeight: { sm: 20, md: 24, lg: 28, xl: 32 },
} as const;

/** @deprecated Use `size.touchMin`. Kept for the tab layout until it migrates. */
export const layout = {
  minTouchTargetSize: size.touchMin,
  tabBarHeight: 64,
} as const;
