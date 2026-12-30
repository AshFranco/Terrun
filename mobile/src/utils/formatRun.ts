import { formatEsDoNumber } from './formatMetrics';

/**
 * P-08 figures (CTZ-33, D-83). The screen shows the number and its unit apart, the moving time as
 * a clock and the pace as `m:ss`, so these complement `formatMetrics.ts` instead of reusing its
 * "24 min 18 s" and "—" formats. Units are fixed symbols, like in `formatMetrics.ts`.
 */
export const RUN_DISTANCE_UNIT = 'km';
export const RUN_PACE_UNIT = '/km';
/** Pace while there is no distance to divide by (D-83). */
export const RUN_PACE_PLACEHOLDER = '--:--';

const METERS_PER_KILOMETER = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const DISTANCE_DECIMALS = 1;

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** Distance without its unit, in es-DO with one decimal: `3412` → `"3.4"`, `0` → `"0.0"`. */
export function formatRunDistance(distanceM: number): string {
  const meters = Number.isFinite(distanceM) && distanceM > 0 ? distanceM : 0;
  return formatEsDoNumber(meters / METERS_PER_KILOMETER, DISTANCE_DECIMALS);
}

/** Moving time as a clock: `1458` → `"24:18"`, `0` → `"00:00"`, `3725` → `"1:02:05"`. */
export function formatRunClock(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(seconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((seconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(rest)}`
    : `${twoDigits(minutes)}:${twoDigits(rest)}`;
}

/**
 * Average pace without its unit: `426` → `"7:06"`. Without distance there is no pace yet, so it
 * shows `--:--` (D-83); with distance it shows the average in every state, paused included.
 */
export function formatRunPace(avgPaceSPerKm: number | null): string {
  if (avgPaceSPerKm === null || !Number.isFinite(avgPaceSPerKm) || avgPaceSPerKm <= 0) {
    return RUN_PACE_PLACEHOLDER;
  }
  const rounded = Math.round(avgPaceSPerKm);
  return `${Math.floor(rounded / SECONDS_PER_MINUTE)}:${twoDigits(rounded % SECONDS_PER_MINUTE)}`;
}
