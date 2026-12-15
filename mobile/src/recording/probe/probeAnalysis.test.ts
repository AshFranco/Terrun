import {
  analyzeProbe,
  haversineDistanceM,
  normalizePoints,
  type ProbePoint,
} from './probeAnalysis';

const START = Date.UTC(2026, 11, 1, 10, 0, 0);

function point(secondsAfterStart: number, latitude = 18.47, longitude = -69.89): ProbePoint {
  return {
    timestamp: START + secondsAfterStart * 1000,
    latitude,
    longitude,
    altitudeM: 21,
    accuracyM: 5,
    speedMps: 3,
  };
}

describe('haversineDistanceM', () => {
  it('measures 1 km between two points 1 km apart on a meridian (MT-01 style)', () => {
    // 1 km of latitude = 1000 / 6_371_000 rad.
    const deltaDegrees = (1000 / 6_371_000) * (180 / Math.PI);
    const distance = haversineDistanceM(point(0, 0, 0), point(1, deltaDegrees, 0));
    expect(distance).toBeCloseTo(1000, 1);
  });
});

describe('normalizePoints', () => {
  it('sorts by time and removes fixes delivered twice', () => {
    const result = normalizePoints([point(4), point(2), point(4), point(0)]);
    expect(result.map((p) => p.timestamp - START)).toEqual([0, 2000, 4000]);
  });
});

describe('analyzeProbe', () => {
  it('reports a continuous run with no gaps over the threshold', () => {
    const points = [0, 2, 4, 6, 8, 10].map((s) => point(s));
    const summary = analyzeProbe(points, { startedAt: START, endedAt: START + 10_000 });

    expect(summary.pointCount).toBe(6);
    expect(summary.durationS).toBe(10);
    expect(summary.maxGapS).toBe(2);
    expect(summary.gapsOverThreshold).toBe(0);
  });

  it('finds the largest silence and counts every gap over 10 s', () => {
    // Points every 2 s, then the service goes quiet for 45 s, then a second 12 s hole.
    const seconds = [0, 2, 4, 49, 51, 63, 65];
    const summary = analyzeProbe(
      seconds.map((s) => point(s)),
      { startedAt: START, endedAt: START + 66_000 },
    );

    expect(summary.maxGapS).toBe(45);
    expect(summary.maxGapStartedAt).toBe(START + 4000);
    expect(summary.gapsOverThreshold).toBe(2);
  });

  it('counts the silence before the first point and after the last one', () => {
    const summary = analyzeProbe([point(30), point(32)], {
      startedAt: START,
      endedAt: START + 3600_000,
    });

    expect(summary.maxGapS).toBe(3600 - 32);
    expect(summary.maxGapStartedAt).toBe(START + 32_000);
    expect(summary.gapsOverThreshold).toBe(2);
  });

  it('treats a run with no points as one gap of the whole duration', () => {
    const summary = analyzeProbe([], { startedAt: START, endedAt: START + 60_000 });

    expect(summary.pointCount).toBe(0);
    expect(summary.maxGapS).toBe(60);
    expect(summary.gapsOverThreshold).toBe(1);
    expect(summary.distanceM).toBe(0);
    expect(summary.medianAccuracyM).toBeNull();
  });

  it('ignores points outside the recording window', () => {
    const summary = analyzeProbe([point(-5), point(1), point(3), point(20)], {
      startedAt: START,
      endedAt: START + 4000,
    });

    expect(summary.pointCount).toBe(2);
  });

  it('adds up the distance and takes the median accuracy', () => {
    const north = (1000 / 6_371_000) * (180 / Math.PI);
    const points: ProbePoint[] = [
      { ...point(0, 0, 0), accuracyM: 4 },
      { ...point(2, north, 0), accuracyM: 10 },
      { ...point(4, 2 * north, 0), accuracyM: null },
      { ...point(6, 3 * north, 0), accuracyM: 6 },
    ];
    const summary = analyzeProbe(points, { startedAt: START, endedAt: START + 6000 });

    expect(summary.distanceM).toBeCloseTo(3000, 0);
    expect(summary.medianAccuracyM).toBe(6);
  });
});
