import { colorSchemes, resolveColorScheme, textStyles, uppercaseTracking } from '@/theme';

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

describe.each(['dark', 'light'] as const)('%s color scheme', (scheme) => {
  const c = colorSchemes[scheme];

  it.each(['base', 'surface', 'raised'] as const)('text is AA on bg.%s', (bg) => {
    expect(contrastRatio(c.text.primary, c.bg[bg])).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(c.text.secondary, c.bg[bg])).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(['base', 'surface'] as const)('accent text is AA on bg.%s', (bg) => {
    expect(contrastRatio(c.brand.accent, c.bg[bg])).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('text on the accent (primary button) is AA', () => {
    expect(contrastRatio(c.brand.onAccent, c.brand.accent)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(['base', 'surface'] as const)('strong border is visible (3:1) on bg.%s', (bg) => {
    expect(contrastRatio(c.border.strong, c.bg[bg])).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it('the route line stands out from its casing (3:1)', () => {
    expect(contrastRatio(c.route.line, c.route.casing)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });
});

describe('resolveColorScheme', () => {
  it('uses dark unless the system explicitly asks for light', () => {
    expect(resolveColorScheme('light')).toBe('light');
    expect(resolveColorScheme('dark')).toBe('dark');
    expect(resolveColorScheme(null)).toBe('dark');
    expect(resolveColorScheme(undefined)).toBe('dark');
  });
});

describe('typography', () => {
  it('never goes below the 11 pt minimum', () => {
    for (const style of Object.values(textStyles)) {
      expect(style.fontSize).toBeGreaterThanOrEqual(11);
    }
  });

  it('adds +0.08 em of tracking to uppercase labels', () => {
    expect(uppercaseTracking(13)).toBe(1.04);
  });
});
