/** Display helpers for the GPS probe screen. Spanish uses a decimal comma. */

export function formatDecimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

/** 0–1 battery level as a whole percentage, or null when unknown. */
export function formatBatteryPercent(level: number | null): string | null {
  return level === null ? null : String(Math.round(level * 100));
}

/** Local wall-clock time HH:MM:SS of a timestamp in ms. */
export function formatClockTime(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (part: number): string => String(part).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
