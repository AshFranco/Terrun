/**
 * Recording session of the tracker (CTZ-33, LLD §5.1), as a pure and immutable state machine:
 *
 *   idle ──start──▶ recording ──pause / auto-pause──▶ paused
 *                       ▲                                │
 *                       └──────resume / moving───────────┘
 *   recording | paused ──finish──▶ finished
 *
 * The screen, the background location task and the local store call these functions and persist
 * what they return; nothing here reads the clock, the GPS or the disk. Live metrics are only for
 * display: the server recalculates the official ones (LLD §4.1).
 */

export type RecordingState = 'idle' | 'recording' | 'paused' | 'finished';

/** `interrupted`: the OS killed the app mid-run; the runner chooses to resume or finish. */
export type PauseReason = 'manual' | 'auto' | 'interrupted';

/**
 * Auto-pause thresholds. The caller passes them in; the LLD §5.1 values to use until the live
 * settings arrive are in `autoPauseFallback.ts`.
 */
export type AutoPauseSettings = {
  isEnabled: boolean;
  /** Below this speed the runner counts as stopped (`activity.auto_pause_speed_mps`). */
  pauseSpeedMps: number;
  /** Seconds below `pauseSpeedMps` before pausing (LLD §5.1: 10 s). */
  pauseDelayS: number;
  /** Above this speed an automatic pause resumes (LLD §5.1: 1 m/s). */
  resumeSpeedMps: number;
};

/** A location fix as the OS delivers it. Times are milliseconds since epoch. */
export type LocationFix = {
  recordedAt: number;
  lat: number;
  lon: number;
  altitudeM: number | null;
  accuracyM: number | null;
  /** Speed reported by the OS; null or negative when unknown. */
  speedMps: number | null;
};

/** A stored point, with the same fields as `GpsPointRequest` (`POST /activities`). */
export type RecordedPoint = LocationFix & {
  seq: number;
  segment: number;
};

export type RecordingSession = {
  state: RecordingState;
  pauseReason: PauseReason | null;
  startedAt: number | null;
  endedAt: number | null;
  /** Segment of the next point; each pause opens a new one. */
  segment: number;
  nextSeq: number;
  /** When the current recording span began (null unless recording). */
  spanStartedAt: number | null;
  /** When the current pause began (null unless paused). */
  pausedAt: number | null;
  /** Milliseconds of moving time in spans already closed. */
  closedMovingMs: number;
  /** Last moment the runner was moving, used by auto-pause. */
  lastMovingAt: number | null;
  /**
   * When the last stored point was recorded, in any segment. Points never go back in time and the
   * run never ends before it: the server rejects the whole upload otherwise (LLD §3.3).
   */
  lastPointAt: number | null;
  /** Last point stored in the current segment, to add distance and derive speed. */
  lastPoint: RecordedPoint | null;
  /**
   * Last fix received during an automatic pause (not stored). Auto-resume derives the speed from
   * it, so after a long stop the runner does not have to cover hundreds of metres to resume.
   */
  lastFixWhilePaused: LocationFix | null;
  distanceM: number;
  /** Gaps cut out of the run, oldest first. Absent in runs stored before it existed. */
  gaps?: readonly RecordingGap[];
  /**
   * Metres between voice cues (CTZ-78), copied from the runner's preference when the run starts and
   * fixed for the whole run. Absent with the cues off and in runs stored before it existed.
   */
  voiceCueIntervalM?: number;
};

/** Why a segment was cut without a pause. */
export type GapReason = 'process_restart';

/**
 * A stretch the run did not record although it never paused: the app's process died and Android
 * brought it back while the runner was away from the screen (CTZ-33, D-93). Neither its distance
 * nor its time count; the points after it start a new segment.
 */
export type RecordingGap = {
  /** Seq of the last point before the gap; null if the segment had none. */
  afterSeq: number | null;
  /** When the cut segment ended: its last point, or the start of its span. */
  fromAt: number;
  /** First fix after the gap, where the new segment starts. */
  toAt: number;
  reason: GapReason;
};

export type LocationResult = {
  session: RecordingSession;
  /** The point to persist right away, or null when the fix is not recorded (paused, idle). */
  point: RecordedPoint | null;
};

export function createRecordingSession(): RecordingSession {
  return {
    state: 'idle',
    pauseReason: null,
    startedAt: null,
    endedAt: null,
    segment: 0,
    nextSeq: 0,
    spanStartedAt: null,
    pausedAt: null,
    closedMovingMs: 0,
    lastMovingAt: null,
    lastPointAt: null,
    lastPoint: null,
    lastFixWhilePaused: null,
    distanceM: 0,
  };
}

export function startRecording(session: RecordingSession, now: number): RecordingSession {
  if (session.state !== 'idle') {
    return session;
  }
  return {
    ...session,
    state: 'recording',
    startedAt: now,
    spanStartedAt: now,
    lastMovingAt: now,
  };
}

/** Manual pause. */
export function pauseRecording(session: RecordingSession, now: number): RecordingSession {
  if (session.state !== 'recording') {
    return session;
  }
  return closeSpan(session, now, 'manual');
}

/** Manual resume; also ends an automatic pause. Opens a new segment. */
export function resumeRecording(session: RecordingSession, now: number): RecordingSession {
  if (session.state !== 'paused') {
    return session;
  }
  return {
    ...session,
    state: 'recording',
    pauseReason: null,
    segment: session.segment + 1,
    spanStartedAt: now,
    pausedAt: null,
    lastMovingAt: now,
    lastPoint: null,
    lastFixWhilePaused: null,
  };
}

export function finishRecording(session: RecordingSession, now: number): RecordingSession {
  if (session.state !== 'recording' && session.state !== 'paused') {
    return session;
  }
  const closed = session.state === 'recording' ? closeSpan(session, now, null) : session;
  // After a forced close the run ended when the app died, not when the runner chose to finish.
  const stoppedAt =
    closed.pauseReason === 'interrupted' && closed.pausedAt !== null ? closed.pausedAt : now;
  // An automatic pause closes when the runner stopped, before the last points were stored.
  const endedAt = Math.max(stoppedAt, closed.lastPointAt ?? stoppedAt);
  return { ...closed, state: 'finished', pauseReason: null, pausedAt: null, endedAt };
}

/**
 * Restores a session read back from local storage after the OS killed the app (LLD §5.1). A
 * session that was recording or paused becomes paused as `interrupted`, closed at the last thing
 * stored (the last point, or the start of the span), so the time the app was dead is neither
 * moving time nor auto-resumed. The screen then offers to resume or finish.
 */
export function interruptRecording(session: RecordingSession): RecordingSession {
  if (session.state === 'paused') {
    return { ...session, pauseReason: 'interrupted' };
  }
  if (session.state !== 'recording') {
    return session;
  }
  const stoppedAt =
    session.lastPoint?.recordedAt ?? session.spanStartedAt ?? session.startedAt ?? 0;
  return closeSpan(session, stoppedAt, 'interrupted');
}

/**
 * Cuts the current segment at a gap without pausing (CTZ-33, D-93): the open span closes at the
 * last point stored, so the gap is not moving time, and a new segment starts at `at`, the first fix
 * after it, so no straight line crosses the gap. The gap is kept in `gaps`. Only a recording
 * session is cut.
 */
export function splitAtGap(
  session: RecordingSession,
  at: number,
  reason: GapReason,
): RecordingSession {
  if (session.state !== 'recording') {
    return session;
  }
  const fromAt = session.lastPoint?.recordedAt ?? session.spanStartedAt ?? at;
  const closed = closeSpan(session, fromAt, null);
  const gap: RecordingGap = { afterSeq: session.lastPoint?.seq ?? null, fromAt, toAt: at, reason };
  return {
    ...closed,
    state: 'recording',
    pauseReason: null,
    segment: session.lastPoint ? session.segment + 1 : session.segment,
    spanStartedAt: at,
    pausedAt: null,
    lastMovingAt: at,
    lastPoint: null,
    gaps: [...(session.gaps ?? []), gap],
  };
}

/**
 * True for a fix the run must not use: the OS may deliver a cached location from before the run
 * (or the resume) started, or the same batch twice.
 */
export function isOutdatedFix(session: RecordingSession, fix: LocationFix): boolean {
  const { spanStartedAt, lastPointAt, lastFixWhilePaused } = session;
  return (
    (spanStartedAt !== null && fix.recordedAt < spanStartedAt) ||
    (lastPointAt !== null && fix.recordedAt <= lastPointAt) ||
    (lastFixWhilePaused !== null && fix.recordedAt <= lastFixWhilePaused.recordedAt)
  );
}

/**
 * Applies a location fix. While recording the point is stored; while auto-paused a fast enough
 * fix resumes in a new segment and becomes its first point. Then auto-pause is checked. An
 * outdated fix (`isOutdatedFix`) changes nothing.
 */
export function applyLocation(
  session: RecordingSession,
  fix: LocationFix,
  settings: AutoPauseSettings,
): LocationResult {
  if (isOutdatedFix(session, fix)) {
    return { session, point: null };
  }

  let current = pauseForSilentStop(session, fix, settings);

  if (current.state === 'paused' && current.pauseReason === 'auto') {
    const previous = current.lastFixWhilePaused ?? current.lastPoint;
    if (fixSpeedMps(fix, previous) < settings.resumeSpeedMps) {
      return { session: { ...current, lastFixWhilePaused: fix }, point: null };
    }
    current = resumeRecording(current, fix.recordedAt);
  }

  if (current.state !== 'recording') {
    return { session: current, point: null };
  }

  const point: RecordedPoint = { ...fix, seq: current.nextSeq, segment: current.segment };
  const legM = current.lastPoint ? haversineDistanceM(current.lastPoint, point) : 0;
  const isMoving = fixSpeedMps(fix, current.lastPoint) >= settings.pauseSpeedMps;

  const recorded: RecordingSession = {
    ...current,
    nextSeq: current.nextSeq + 1,
    lastPointAt: fix.recordedAt,
    lastPoint: point,
    distanceM: current.distanceM + legM,
    lastMovingAt: isMoving ? fix.recordedAt : current.lastMovingAt,
  };
  return { session: checkAutoPause(recorded, fix.recordedAt, settings), point };
}

/**
 * Called periodically (e.g. every second) so auto-pause also triggers when the runner stops and
 * the OS stops sending fixes (the location request filters by 5 m).
 */
export function tickRecording(
  session: RecordingSession,
  now: number,
  settings: AutoPauseSettings,
): RecordingSession {
  return checkAutoPause(session, now, settings);
}

export type LiveMetrics = {
  distanceM: number;
  movingTimeS: number;
  /** Average pace in seconds per km, or null until there is distance to divide by. */
  avgPaceSPerKm: number | null;
};

export function liveMetrics(session: RecordingSession, now: number): LiveMetrics {
  const openSpanMs =
    session.state === 'recording' && session.spanStartedAt !== null
      ? Math.max(0, now - session.spanStartedAt)
      : 0;
  const movingTimeS = Math.floor((session.closedMovingMs + openSpanMs) / 1000);
  const distanceKm = session.distanceM / 1000;
  return {
    distanceM: session.distanceM,
    movingTimeS,
    avgPaceSPerKm: distanceKm > 0 ? movingTimeS / distanceKm : null,
  };
}

/**
 * With the screen locked nothing calls `tickRecording`, and the OS sends no fixes while the runner
 * stands still (5 m filter), so a stop only shows as a gap before a moving fix. If the run barely
 * advanced over a gap longer than the pause delay, the stop is closed as an automatic pause. A gap
 * with real progress (lost signal) stays in the run.
 */
function pauseForSilentStop(
  session: RecordingSession,
  fix: LocationFix,
  settings: AutoPauseSettings,
): RecordingSession {
  const { lastPoint, lastMovingAt } = session;
  if (!settings.isEnabled || session.state !== 'recording' || !lastPoint || lastMovingAt === null) {
    return session;
  }
  const gapS = (fix.recordedAt - lastPoint.recordedAt) / 1000;
  if (
    gapS < settings.pauseDelayS ||
    fixSpeedMps(fix, lastPoint) < settings.pauseSpeedMps ||
    haversineDistanceM(lastPoint, fix) / gapS >= settings.pauseSpeedMps
  ) {
    return session;
  }
  return closeSpan(session, lastMovingAt, 'auto');
}

function checkAutoPause(
  session: RecordingSession,
  now: number,
  settings: AutoPauseSettings,
): RecordingSession {
  if (!settings.isEnabled || session.state !== 'recording' || session.lastMovingAt === null) {
    return session;
  }
  if (now - session.lastMovingAt < settings.pauseDelayS * 1000) {
    return session;
  }
  // The span ends when the runner stopped, so the wait before pausing is not moving time.
  return closeSpan(session, session.lastMovingAt, 'auto');
}

function closeSpan(
  session: RecordingSession,
  endedAt: number,
  reason: PauseReason | null,
): RecordingSession {
  const spanMs = session.spanStartedAt === null ? 0 : Math.max(0, endedAt - session.spanStartedAt);
  return {
    ...session,
    state: 'paused',
    pauseReason: reason,
    closedMovingMs: session.closedMovingMs + spanMs,
    spanStartedAt: null,
    pausedAt: endedAt,
    lastFixWhilePaused: null,
  };
}

/** The OS speed when known; otherwise the speed from the previous fix or point. */
function fixSpeedMps(
  fix: LocationFix,
  previous: Pick<LocationFix, 'recordedAt' | 'lat' | 'lon'> | null,
): number {
  if (fix.speedMps !== null && fix.speedMps >= 0) {
    return fix.speedMps;
  }
  if (!previous || fix.recordedAt <= previous.recordedAt) {
    return 0;
  }
  return haversineDistanceM(previous, fix) / ((fix.recordedAt - previous.recordedAt) / 1000);
}

const EARTH_RADIUS_M = 6_371_000;

export function haversineDistanceM(
  a: Pick<LocationFix, 'lat' | 'lon'>,
  b: Pick<LocationFix, 'lat' | 'lon'>,
): number {
  const toRad = (degrees: number): number => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}
