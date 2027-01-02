import { StyleSheet } from 'react-native';

import {
  colorPalettes,
  colors,
  overlay,
  resolveColorScheme,
  typography,
  uppercaseTracking,
} from '@/theme';

function relativeLuminance(hex: string): number {
  const linear = (start: number): number => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

describe.each(['dark', 'light'] as const)('%s palette', (scheme) => {
  const c = colorPalettes[scheme];

  it.each(['primary', 'surface', 'elevated'] as const)('text is AA on background.%s', (bg) => {
    expect(contrastRatio(c.text.primary, c.background[bg])).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(c.text.secondary, c.background[bg])).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(c.text.muted, c.background[bg])).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(['primary', 'surface', 'elevated'] as const)(
    'the accent is AA as text on background.%s',
    (bg) => {
      expect(contrastRatio(c.brand.primary, c.background[bg])).toBeGreaterThanOrEqual(AA_TEXT);
    },
  );

  it('text on the accent (primary button) is AA', () => {
    expect(contrastRatio(c.brand.onPrimary, c.brand.primary)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(['primary', 'surface'] as const)(
    'field borders and map graphics reach 3:1 on background.%s',
    (bg) => {
      for (const graphic of [c.border.strong, c.route, ...Object.values(c.territory)]) {
        expect(contrastRatio(graphic, c.background[bg])).toBeGreaterThanOrEqual(AA_NON_TEXT);
      }
    },
  );

  it.each(['primary', 'surface', 'elevated'] as const)(
    'errors, progress and confirmations are AA on background.%s',
    (bg) => {
      expect(contrastRatio(c.danger, c.background[bg])).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.progress, c.background[bg])).toBeGreaterThanOrEqual(AA_NON_TEXT);
      expect(contrastRatio(c.success, c.background[bg])).toBeGreaterThanOrEqual(AA_NON_TEXT);
    },
  );

  it('text on a destructive button is AA', () => {
    expect(contrastRatio(c.onDanger, c.danger)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('the route casing is the base background', () => {
    expect(c.routeCasing).toBe(c.background.primary);
  });
});

it('the default colors export is the dark palette', () => {
  expect(colors).toBe(colorPalettes.dark);
});

describe('resolveColorScheme', () => {
  it('follows the system, and is dark unless it explicitly asks for light', () => {
    expect(resolveColorScheme('light')).toBe('light');
    expect(resolveColorScheme('dark')).toBe('dark');
    expect(resolveColorScheme(null)).toBe('dark');
    expect(resolveColorScheme(undefined)).toBe('dark');
  });
});

describe('typography', () => {
  it('never goes below the 11 pt minimum', () => {
    for (const style of Object.values(typography.scale)) {
      expect(style.fontSize).toBeGreaterThanOrEqual(11);
    }
    expect(Math.min(...Object.values(typography.size))).toBe(11);
  });

  it('exposes one Saira family per weight, only the four the brand uses (D-67)', () => {
    expect(typography.fontFamily).toEqual({
      regular: 'Saira_400Regular',
      medium: 'Saira_500Medium',
      bold: 'Saira_700Bold',
      extrabold: 'Saira_800ExtraBold',
    });
  });

  it('never sets fontWeight, which makes Android drop a Saira family for the system font', () => {
    for (const style of [...Object.values(typography.font), ...Object.values(typography.scale)]) {
      expect(style).not.toHaveProperty('fontWeight');
      expect(Object.values(typography.fontFamily)).toContain(style.fontFamily);
    }
  });

  it('names a family in every scale style, since React Native ignores fontWeight for it', () => {
    expect(typography.scale.display.fontFamily).toBe('Saira_800ExtraBold');
    expect(typography.scale.titleLg.fontFamily).toBe('Saira_700Bold');
    expect(typography.scale.label.fontFamily).toBe('Saira_500Medium');
    expect(typography.scale.body.fontFamily).toBe('Saira_400Regular');
  });

  it('adds +0.08 em of tracking to uppercase labels', () => {
    expect(uppercaseTracking(13)).toBe(1.04);
  });

  it('spreads tabular numbers into a stylesheet (checked by `npm run typecheck`)', () => {
    const styles = StyleSheet.create({
      metric: { ...typography.scale.body, ...typography.tabularNumbers },
    });
    expect(styles.metric.fontVariant).toEqual(['tabular-nums']);
  });
});

describe('overlay', () => {
  it('is the same black veil in both schemes, so a light screen also dims behind a dialog', () => {
    expect(overlay).toEqual({ scrim: '#000000', scrimOpacity: 0.55 });
    expect(Object.keys(colorPalettes.light)).not.toContain('overlay');
    expect(Object.keys(colorPalettes.dark)).not.toContain('overlay');
  });
});
