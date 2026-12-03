import {
  formatCaloriesKcal,
  formatDistanceKm,
  formatDuration,
  formatElevationM,
  formatPaceMinPerKm,
  formatSignedCountDelta,
  formatSignedDistanceDeltaKm,
} from './formatMetrics';

describe('formatMetrics (SI presentation helpers)', () => {
  it('formats distance from meters to kilometers with two decimals', () => {
    expect(formatDistanceKm(0)).toBe('0.00 km');
    expect(formatDistanceKm(5230.4)).toBe('5.23 km');
    expect(formatDistanceKm(42195)).toBe('42.20 km');
  });

  it('formats duration in seconds into Spanish human-readable units', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(1500)).toBe('25 min');
    expect(formatDuration(1505)).toBe('25 min 05 s');
    expect(formatDuration(5400)).toBe('1 h 30 min');
  });

  it('formats pace in seconds per kilometer and handles null/zero', () => {
    expect(formatPaceMinPerKm(null)).toBe('—');
    expect(formatPaceMinPerKm(0)).toBe('—');
    expect(formatPaceMinPerKm(330)).toBe('5:30 /km');
    expect(formatPaceMinPerKm(295)).toBe('4:55 /km');
  });

  it('formats elevation, calories, and signed period deltas', () => {
    expect(formatElevationM(124.6)).toBe('125 m');
    expect(formatCaloriesKcal(612.2)).toBe('612 kcal');

    expect(formatSignedDistanceDeltaKm(15000, 10000)).toBe('+5.00 km');
    expect(formatSignedDistanceDeltaKm(8000, 10500)).toBe('-2.50 km');
    expect(formatSignedDistanceDeltaKm(5000, 5000)).toBe('0.00 km');

    expect(formatSignedCountDelta(5, 2)).toBe('+3');
    expect(formatSignedCountDelta(1, 4)).toBe('-3');
    expect(formatSignedCountDelta(3, 3)).toBe('0');
  });
});
