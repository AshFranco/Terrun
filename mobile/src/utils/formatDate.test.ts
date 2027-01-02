import { formatDayMonth, formatLocalDate, formatRecentDateTime } from './formatDate';

/** Instants in the time zone of the phone, so the test passes in any of them. */
const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();
const NOW = new Date(2027, 0, 1, 20, 0);

describe('dates as people say them', () => {
  it('says today and yesterday', () => {
    expect(formatRecentDateTime(at(2027, 0, 1, 6, 42), NOW)).toBe('Hoy, 06:42');
    expect(formatRecentDateTime(at(2026, 11, 31, 18, 20), NOW)).toBe('Ayer, 18:20');
  });

  it('adds the year only when the day and the month are not enough', () => {
    expect(formatRecentDateTime(at(2026, 11, 30, 9, 0), NOW)).toBe('30 dic, 09:00');
    expect(formatRecentDateTime(at(2025, 11, 30, 9, 0), NOW)).toBe('30 dic 2025 · 09:00');
  });

  it('formats a day without time and tolerates an invalid instant', () => {
    expect(formatDayMonth(at(2026, 11, 29, 12, 0))).toBe('29 dic');
    expect(formatLocalDate(at(2026, 11, 29, 12, 0))).toBe('29 dic 2026');
    expect(formatLocalDate('no es una fecha')).toBe(formatDayMonth(''));
  });
});
