const METERS_PER_KILOMETER = 1000;
const SECONDS_PER_MINUTE = 60;
const METERS_PER_SECOND_TO_KMH = 3.6;
const SECONDS_PER_HOUR = 3600;
const DISTANCE_DECIMALS = 1;
const ZERO_DISTANCE_DELTA_THRESHOLD_KM = 0.05;

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats a non-negative number in `es-DO` style (comma for thousands, dot for decimals) without
 * relying on `Intl`, so Hermes and Jest always produce the exact same string.
 */
export function formatEsDoNumber(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals);
  const [integerPart, fractionalPart] = fixed.split('.');
  const groupedInteger = (integerPart ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fractionalPart !== undefined ? `${groupedInteger}.${fractionalPart}` : groupedInteger;
}

/**
 * Formats SI meters as kilometers in `es-DO` with one decimal (e.g. `5230` -> `"5.2 km"`,
 * `1250400` -> `"1,250.4 km"`). Per `04-ESTANDARES-DESARROLLO.md` §3.2, SI conversions happen
 * exclusively in `src/utils/format*.ts`.
 */
export function formatDistanceKm(distanceM: number): string {
  const safeMeters = Number.isFinite(distanceM) && distanceM > 0 ? distanceM : 0;
  return `${formatEsDoNumber(safeMeters / METERS_PER_KILOMETER, DISTANCE_DECIMALS)} km`;
}

/**
 * Formats SI seconds into a compact human-readable Spanish duration (`0 min`, `45 s`, `24 min 10 s`, `1 h 30 min`).
 */
export function formatDuration(totalSeconds: number): string {
  const safeSeconds =
    Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;

  if (safeSeconds === 0) {
    return '0 min';
  }

  if (safeSeconds < SECONDS_PER_MINUTE) {
    return `${safeSeconds} s`;
  }

  if (safeSeconds < SECONDS_PER_HOUR) {
    const minutes = Math.floor(safeSeconds / SECONDS_PER_MINUTE);
    const seconds = safeSeconds % SECONDS_PER_MINUTE;
    return seconds === 0 ? `${minutes} min` : `${minutes} min ${padTwoDigits(seconds)} s`;
  }

  const hours = Math.floor(safeSeconds / SECONDS_PER_HOUR);
  const remainingMinutes = Math.floor((safeSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  return `${hours} h ${padTwoDigits(remainingMinutes)} min`;
}

/** Time of a run as on a watch: `24:22`, `1:35:10`. */
export function formatClock(totalSeconds: number): string {
  const safeSeconds =
    Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(safeSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((safeSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = padTwoDigits(safeSeconds % SECONDS_PER_MINUTE);
  return hours > 0 ? `${hours}:${padTwoDigits(minutes)}:${seconds}` : `${minutes}:${seconds}`;
}

export function formatSpeedKmh(speedMps: number): string {
  const safeSpeed = Number.isFinite(speedMps) && speedMps > 0 ? speedMps : 0;
  return `${formatEsDoNumber(safeSpeed * METERS_PER_SECOND_TO_KMH, DISTANCE_DECIMALS)} km/h`;
}

/**
 * Formats pace in seconds per kilometer (`330` -> `"5:30 /km"`, `null` -> `"—"`).
 */
export function formatPaceMinPerKm(avgPaceSPerKm: number | null): string {
  if (avgPaceSPerKm === null || !Number.isFinite(avgPaceSPerKm) || avgPaceSPerKm <= 0) {
    return '—';
  }

  const rounded = Math.round(avgPaceSPerKm);
  const minutes = Math.floor(rounded / SECONDS_PER_MINUTE);
  const seconds = rounded % SECONDS_PER_MINUTE;
  return `${minutes}:${padTwoDigits(seconds)} /km`;
}

export function formatElevationM(elevationGainM: number): string {
  const safeMeters = Number.isFinite(elevationGainM) && elevationGainM > 0 ? elevationGainM : 0;
  return `${formatEsDoNumber(Math.round(safeMeters), 0)} m`;
}

export function formatCaloriesKcal(calories: number): string {
  const safeCalories = Number.isFinite(calories) && calories > 0 ? calories : 0;
  return `${formatEsDoNumber(Math.round(safeCalories), 0)} kcal`;
}

export function formatSignedDistanceDeltaKm(currentM: number, previousM: number): string {
  const deltaKm = (currentM - previousM) / METERS_PER_KILOMETER;
  if (!Number.isFinite(deltaKm) || Math.abs(deltaKm) < ZERO_DISTANCE_DELTA_THRESHOLD_KM) {
    return '0.0 km';
  }
  const sign = deltaKm > 0 ? '+' : '-';
  return `${sign}${formatEsDoNumber(Math.abs(deltaKm), DISTANCE_DECIMALS)} km`;
}

export function formatSignedCountDelta(current: number, previous: number): string {
  const delta = Math.trunc(current) - Math.trunc(previous);
  if (!Number.isFinite(delta) || delta === 0) {
    return '0';
  }
  const formatted = formatEsDoNumber(Math.abs(delta), 0);
  return delta > 0 ? `+${formatted}` : `-${formatted}`;
}
