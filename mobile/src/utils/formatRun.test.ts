import { formatRunClock, formatRunDistance, formatRunPace } from './formatRun';

describe('P-08 formats (D-83)', () => {
  it('shows the distance in km with one decimal and a dot', () => {
    expect(formatRunDistance(0)).toBe('0.0');
    expect(formatRunDistance(3412)).toBe('3.4');
    expect(formatRunDistance(1_250_400)).toBe('1,250.4');
    expect(formatRunDistance(-5)).toBe('0.0');
  });

  it('shows the moving time as a clock', () => {
    expect(formatRunClock(0)).toBe('00:00');
    expect(formatRunClock(1458)).toBe('24:18');
    expect(formatRunClock(3725)).toBe('1:02:05');
    expect(formatRunClock(59.9)).toBe('00:59');
  });

  it('shows the average pace, or --:-- while there is no distance', () => {
    expect(formatRunPace(null)).toBe('--:--');
    expect(formatRunPace(0)).toBe('--:--');
    expect(formatRunPace(426)).toBe('7:06');
    expect(formatRunPace(359.6)).toBe('6:00');
  });
});
