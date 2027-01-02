/**
 * Design tokens for the mobile app (CTZ-10, `docs/DECISIONES.md` D-52).
 * Screens never use raw colors, font sizes or spacing values (`docs/04-ESTANDARES-DESARROLLO.md` §5).
 *
 * `colors` is the dark palette (the primary scheme) and keeps its original shape, so files that
 * import it directly keep working. Components that follow the system scheme use `useTheme()`,
 * which returns `darkColors` or `lightColors` with the same shape. Every text pair meets WCAG AA
 * (checked in `tokens.test.ts`).
 */

import type { TextStyle } from 'react-native';

export type ColorSchemeName = 'dark' | 'light';

export type ColorPalette = {
  background: { primary: string; surface: string; elevated: string };
  /** `muted` is the inactive tab color; it uses the secondary text value so it stays AA. */
  text: { primary: string; secondary: string; muted: string };
  /** `primary` is the only accent. White on the dark accent is 1.99:1, so use `onPrimary`. */
  brand: { primary: string; onPrimary: string };
  /** `subtle` is decorative (cards); `strong` is for field borders and needs 3:1. */
  border: { subtle: string; strong: string };
  /** Map states never rely on color alone: own = dots, other = stripes, progress = dashed. */
  territory: { own: string; other: string; free: string; progress: string };
  /** Route line on the map: a graphic, never text. */
  route: string;
  routeCasing: string;
  /** Errors and destructive actions, always next to an icon or text. */
  danger: string;
  onDanger: string;
  /** Player progress (XP, badges, avatars): a neighbor of the accent that is not a territory. */
  progress: string;
  /** Confirmation icon of a finished step. */
  success: string;
  /** Dims the screen behind a bottom sheet. */
  scrim: string;
};

export const darkColors: ColorPalette = {
  background: { primary: '#0B0D12', surface: '#151A24', elevated: '#252A38' },
  text: { primary: '#DDE3EE', secondary: '#9AA3B5', muted: '#9AA3B5' },
  brand: { primary: '#19C6FF', onPrimary: '#0B0D12' },
  border: { subtle: '#2C3345', strong: '#667290' },
  territory: { own: '#3FBF6F', other: '#A08CF5', free: '#6B7794', progress: '#DDE3EE' },
  route: '#19C6FF',
  routeCasing: '#0B0D12',
  danger: '#FF8A80',
  onDanger: '#0B0D12',
  progress: '#7C9CFF',
  success: '#3CD6C2',
  scrim: 'rgba(5, 7, 11, 0.66)',
};

export const lightColors: ColorPalette = {
  background: { primary: '#F2F4F8', surface: '#FFFFFF', elevated: '#E4E8F0' },
  text: { primary: '#0B0D12', secondary: '#566073', muted: '#566073' },
  brand: { primary: '#006B96', onPrimary: '#FFFFFF' },
  border: { subtle: '#D5DBE6', strong: '#7A8499' },
  territory: { own: '#1E8F4A', other: '#5B4BD6', free: '#6F7A92', progress: '#0B0D12' },
  route: '#0A86B8',
  routeCasing: '#F2F4F8',
  danger: '#B3261E',
  onDanger: '#FFFFFF',
  progress: '#3F56C9',
  success: '#0F7F72',
  scrim: 'rgba(5, 7, 11, 0.66)',
};

export const colorPalettes: Readonly<Record<ColorSchemeName, ColorPalette>> = {
  dark: darkColors,
  light: lightColors,
};

/** Dark palette, the primary scheme. Prefer `useTheme().colors` in components. */
export const colors = darkColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/**
 * Saira is the only typeface, in four weights (D-67). In React Native each weight is its own
 * family, so a weight is chosen by `fontFamily` alone: use `font.<weight>` (or a `scale` style)
 * and never set `fontWeight`. Checked in the Android emulator: `fontWeight: '700'` next to a
 * Saira family makes Android look for a bold variant that does not exist and draw the system
 * font instead.
 *
 * The family names are fixed, not switched at runtime: Expo Router evaluates the route modules
 * (and their `StyleSheet.create`) before the root layout mounts, so a flag flipped after loading
 * would never reach them. Instead the root layout keeps the splash screen up until the fonts
 * load (`useBrandFonts`). If loading fails, Android does not find the family and draws the
 * system font, in its regular weight.
 */
const fontFamily = {
  regular: 'Saira_400Regular',
  medium: 'Saira_500Medium',
  bold: 'Saira_700Bold',
  extrabold: 'Saira_800ExtraBold',
} as const;

export type FontWeightName = keyof typeof fontFamily;

export type FontToken = {
  fontFamily: (typeof fontFamily)[FontWeightName];
};

export type TextStyleToken = FontToken & {
  fontSize: number;
  lineHeight: number;
};

/** Spread to change only the weight of a `scale` style, e.g. a selected chip. */
const font: Record<FontWeightName, FontToken> = {
  regular: { fontFamily: fontFamily.regular },
  medium: { fontFamily: fontFamily.medium },
  bold: { fontFamily: fontFamily.bold },
  extrabold: { fontFamily: fontFamily.extrabold },
};

function textStyle(name: FontWeightName, fontSize: number, lineHeight: number): TextStyleToken {
  return { fontSize, lineHeight, ...font[name] };
}

/**
 * Spread into any style that shows metrics (pace, distance, time) so digits line up. Typed as a
 * text style (not `as const`) so it can be spread into `StyleSheet.create`.
 */
const tabularNumbers: Pick<TextStyle, 'fontVariant'> = { fontVariant: ['tabular-nums'] };

/**
 * `size` and `lineHeight` share keys: `size.md` goes with `lineHeight.md`. `scale` is the same
 * type scale as ready-to-spread styles. Caption (11) is the absolute minimum.
 */
export const typography = {
  size: { xs: 11, sm: 13, md: 14, lg: 16, xl: 22, xxl: 34 },
  lineHeight: { xs: 15, sm: 16, md: 21, lg: 20, xl: 26, xxl: 36 },
  fontFamily,
  font,
  scale: {
    display: textStyle('extrabold', 34, 36),
    titleLg: textStyle('bold', 22, 26),
    titleMd: textStyle('bold', 16, 20),
    body: textStyle('regular', 14, 21),
    label: textStyle('medium', 13, 16),
    caption: textStyle('regular', 11, 15),
    /** Visited-cell count in the P-13 progress card (v2 proposal, D-69): Saira 800 at 40. */
    heroNumber: textStyle('extrabold', 40, 44),
    /** Headline of the welcome screen. */
    headline: textStyle('extrabold', 30, 34),
    /** Title of a screen or a sheet. */
    titleXl: textStyle('bold', 26, 31),
    /** Title of a tab. */
    titleTab: textStyle('bold', 24, 30),
    titleSm: textStyle('bold', 15, 20),
    bodyLg: textStyle('regular', 15, 22),
    bodySm: textStyle('regular', 13, 18),
    /** Smallest text with information in it. */
    note: textStyle('regular', 12, 16),
    button: textStyle('bold', 16, 20),
  },
  tabularNumbers,
} as const;

/** Uppercase labels get +0.08 em of tracking; everything else keeps 0. */
export function uppercaseTracking(fontSize: number): number {
  return Math.round(fontSize * 0.08 * 100) / 100;
}

/** `card` is the P-13 zone card (D-69) and the buttons. */
export const radius = {
  sm: 8,
  md: 12,
  card: 14,
  tile: 16,
  lg: 20,
  /** Sheet over a map. */
  sheet: 26,
  full: 999,
} as const;

/**
 * P-13 progress card (v2 proposal, D-69): radius of each slot of the 7-cell component. The
 * small version on the map card uses 11.5; the cell is drawn at 93 % of the slot.
 */
export const progressHero = { cellRadius: 17 } as const;

// Minimum touch target required by docs/04-ESTANDARES-DESARROLLO.md §5 (44x44 pt)
export const layout = {
  minTouchTargetSize: 44,
  /** Buttons and text fields. */
  controlHeight: 52,
  tabBarHeight: 64,
} as const;

/** Durations in ms. */
export const motion = { fast: 160, base: 280, slow: 600 } as const;

export const opacity = {
  fillTerritory: 0.24,
  fillZoneFree: 0.08,
  fillZoneProgress: 0.6,
  /** Green fill of a zone in progress, which grows with the visited cells. */
  fillZoneLevel: 0.18,
  fillZoneOwned: 0.36,
  fillZoneAtRisk: 0.07,
  fillZoneOther: 0.26,
  patternZone: 0.6,
  /** Line between two zones of the same group. */
  seamZone: 0.4,
  strokeTerritory: 0.9,
  strokeZoneFree: 0.6,
  strokeZoneOwned: 1,
  disabled: 0.4,
  pressed: 0.8,
  /** A field that only receives touches and text; something else draws its value. */
  touchOnly: 0.02,
  /** Zones drawn over the header map. */
  fillHeaderZone: 0.34,
} as const;

/**
 * Veil behind a dialog (P-08 state 8): black at 55 % in both schemes, so a light screen also
 * dims. Apply `scrim` as the color of a full-screen layer with `scrimOpacity` as its opacity.
 */
export const overlay = { scrim: '#000000', scrimOpacity: 0.55 } as const;

/** Tabler Icons: 24 grid, stroke 2. Icon-only buttons always carry an accessibilityLabel. */
export const icon = { size: 24, stroke: 2 } as const;
