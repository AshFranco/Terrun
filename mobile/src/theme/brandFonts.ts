/**
 * Loads the four Saira weights the tokens use (D-67). Each weight is imported from its own
 * subpath so Metro bundles 4 font files instead of the 18 in the package.
 */
import { Saira_400Regular } from '@expo-google-fonts/saira/400Regular';
import { Saira_500Medium } from '@expo-google-fonts/saira/500Medium';
import { Saira_700Bold } from '@expo-google-fonts/saira/700Bold';
import { Saira_800ExtraBold } from '@expo-google-fonts/saira/800ExtraBold';
import { useFonts } from 'expo-font';

import { typography } from './tokens';

/** Keyed by the family names in `typography.fontFamily`, so the tokens and the loader agree. */
export const brandFontSources = {
  [typography.fontFamily.regular]: Saira_400Regular,
  [typography.fontFamily.medium]: Saira_500Medium,
  [typography.fontFamily.bold]: Saira_700Bold,
  [typography.fontFamily.extrabold]: Saira_800ExtraBold,
};

export type BrandFontsState = {
  /** True once loading finished, whether it worked or not: the app can render. */
  isSettled: boolean;
  /** True only when every Saira weight loaded; otherwise text falls back to the system font. */
  isLoaded: boolean;
  error: Error | null;
};

export function useBrandFonts(): BrandFontsState {
  const [isLoaded, error] = useFonts(brandFontSources);
  return { isSettled: isLoaded || error !== null, isLoaded, error };
}
