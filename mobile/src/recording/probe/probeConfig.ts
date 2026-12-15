/**
 * The GPS probe screen (CTZ-20) only exists in builds made with the EAS `preview` profile, which
 * sets this variable (`mobile/eas.json`). Expo inlines `EXPO_PUBLIC_*` values at build time.
 */
export function isGpsProbeEnabled(
  value: string | undefined = process.env.EXPO_PUBLIC_ENABLE_GPS_PROBE,
): boolean {
  return value === 'true';
}

/** How many recent points the screen lists; the full run goes in the exported file. */
export const RECENT_POINTS_SHOWN = 20;

/** While the screen is visible, it re-reads the stored points this often (ms). */
export const SCREEN_REFRESH_MS = 5000;
