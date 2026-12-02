/**
 * Pure analysis of a background GPS probe run (CTZ-20, D-53).
 * The report does not use "expected points = duration / interval": the location request filters
 * by distance as well as time, so a runner standing still legitimately produces no points.
 * Continuity is measured with gaps instead.
 */

export type ProbePoint = {
  /** Milliseconds since epoch, as reported by the OS for the fix. */
  timestamp: number;
  latitude: number;
  longitude: number;
  /** Same fields as `gps_point` (LLD §2.3) so the CTZ-33 tracker can reuse the format. */
  altitudeM: number | null;
  accuracyM: number | null;
  speedMps: number | null;
};

export type ProbeWindow = {
  /** Milliseconds since epoch when recording started and stopped. */
  startedAt: number;
  endedAt: number;
};

export type ProbeSummary = {
  pointCount: number;
  durationS: number;
  /** Largest silence in seconds, counting from start to the first point and from the last point to the end. */
  maxGapS: number;
  /** When the largest silence began (ms since epoch), to match it with what the tester was doing. */
  maxGapStartedAt: number;
  gapsOverThreshold: number;
  gapThresholdS: number;
  distanceM: number;
  medianAccuracyM: number | null;
};

/** Gaps longer than this are counted separately in the report (the field-test checklist uses 10 s). */
export const DEFAULT_GAP_THRESHOLD_S = 10;

const EARTH_RADIUS_M = 6_371_000;

export function haversineDistanceM(a: ProbePoint, b: ProbePoint): number {
  const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Sorts by time and drops repeated fixes (the OS can deliver the same fix in two batches). */
export function normalizePoints(points: readonly ProbePoint[]): ProbePoint[] {
  const byTime = [...points].sort((a, b) => a.timestamp - b.timestamp);
  return byTime.filter(
    (point, index) => index === 0 || point.timestamp !== byTime[index - 1]?.timestamp,
  );
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 0 ? ((sorted[middle - 1] ?? upper) + upper) / 2 : upper;
}

export function analyzeProbe(
  rawPoints: readonly ProbePoint[],
  window: ProbeWindow,
  gapThresholdS: number = DEFAULT_GAP_THRESHOLD_S,
): ProbeSummary {
  const points = normalizePoints(rawPoints).filter(
    (point) => point.timestamp >= window.startedAt && point.timestamp <= window.endedAt,
  );
  const boundaries = [window.startedAt, ...points.map((point) => point.timestamp), window.endedAt];

  let maxGapMs = 0;
  let maxGapStartedAt = window.startedAt;
  let gapsOverThreshold = 0;
  for (let index = 1; index < boundaries.length; index += 1) {
    const from = boundaries[index - 1] ?? window.startedAt;
    const gapMs = (boundaries[index] ?? from) - from;
    if (gapMs > maxGapMs) {
      maxGapMs = gapMs;
      maxGapStartedAt = from;
    }
    if (gapMs > gapThresholdS * 1000) {
      gapsOverThreshold += 1;
    }
  }

  let distanceM = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (previous && current) {
      distanceM += haversineDistanceM(previous, current);
    }
  }

  return {
    pointCount: points.length,
    durationS: Math.max(0, (window.endedAt - window.startedAt) / 1000),
    maxGapS: maxGapMs / 1000,
    maxGapStartedAt,
    gapsOverThreshold,
    gapThresholdS,
    distanceM,
    medianAccuracyM: median(
      points.flatMap((point) => (point.accuracyM === null ? [] : [point.accuracyM])),
    ),
  };
}
