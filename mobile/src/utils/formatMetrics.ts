const METERS_PER_KILOMETER = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats SI meters as kilometers with two decimals (e.g. `5230` -> `"5.23 km"`).
 * Per `04-ESTANDARES-DESARROLLO.md` §3.2, SI conversions happen exclusively in `src/utils/format*.ts`.
 */
export function formatDistanceKm(distanceM: number): string {
  const safeMeters = Number.isFinite(distanceM) && distanceM > 0 ? distanceM : 0;
  return `${(safeMeters / METERS_PER_KILOMETER).toFixed(2)} km`;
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
  return `${Math.round(safeMeters)} m`;
}

export function formatCaloriesKcal(calories: number): string {
  const safeCalories = Number.isFinite(calories) && calories > 0 ? calories : 0;
  return `${Math.round(safeCalories)} kcal`;
}

export function formatSignedDistanceDeltaKm(currentM: number, previousM: number): string {
  const deltaKm = (currentM - previousM) / METERS_PER_KILOMETER;
  if (Math.abs(deltaKm) < 0.005) {
    return '0.00 km';
  }
  const sign = deltaKm > 0 ? '+' : '-';
  return `${sign}${Math.abs(deltaKm).toFixed(2)} km`;
}

export function formatSignedCountDelta(current: number, previous: number): string {
  const delta = Math.trunc(current) - Math.trunc(previous);
  if (delta === 0) {
    return '0';
  }
  return delta > 0 ? `+${delta}` : String(delta);
}
