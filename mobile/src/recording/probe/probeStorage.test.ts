import { buildReport, parseBatches, type ProbeSession } from './probeStorage';

const START = Date.UTC(2026, 11, 1, 10, 0, 0);

const session: ProbeSession = {
  startedAt: START,
  endedAt: START + 10_000,
  batteryStart: 0.9,
  batteryEnd: 0.85,
  batteryOptimizationEnabled: true,
  device: { platform: 'android', osVersion: '14 (API 34)', brand: 'samsung', model: 'SM-A146M' },
  serviceAliveAtStop: true,
  exportedAt: null,
};

function batch(...seconds: number[]): string {
  return JSON.stringify(
    seconds.map((s) => ({
      timestamp: START + s * 1000,
      latitude: 18.47,
      longitude: -69.89,
      altitudeM: 21,
      accuracyM: 5,
      speedMps: 3,
    })),
  );
}

describe('parseBatches', () => {
  it('joins the points of every batch file', () => {
    const { points, unreadable } = parseBatches([batch(0, 2), batch(4)]);
    expect(points).toHaveLength(3);
    expect(unreadable).toBe(0);
  });

  it('counts corrupt or unexpected files instead of failing the whole report', () => {
    const { points, unreadable } = parseBatches([batch(0), '{"half', '{"not":"an array"}']);
    expect(points).toHaveLength(1);
    expect(unreadable).toBe(2);
  });

  it('drops entries that are not points', () => {
    const { points } = parseBatches([JSON.stringify([{ timestamp: START }, null, 'x'])]);
    expect(points).toHaveLength(0);
  });
});

describe('buildReport', () => {
  it('includes the summary, the device and the sorted points once the run has ended', () => {
    const { points } = parseBatches([batch(8, 10), batch(0, 2)]);
    const report = buildReport(session, points, 0, [], 'bare');

    expect(report.format).toBe('terrun-gps-probe');
    expect(report.runtime).toBe('bare');
    expect(report.session.device.model).toBe('SM-A146M');
    expect(report.points.map((p) => p.timestamp - START)).toEqual([0, 2000, 8000, 10_000]);
    expect(report.summary?.maxGapS).toBe(6);
  });

  it('has no summary while the run is still recording', () => {
    const report = buildReport({ ...session, endedAt: null }, [], 0, [], null);
    expect(report.summary).toBeNull();
  });
});
