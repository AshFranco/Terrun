import {
  applyLocation,
  createRecordingSession,
  finishRecording,
  haversineDistanceM,
  interruptRecording,
  liveMetrics,
  pauseRecording,
  resumeRecording,
  splitAtGap,
  startRecording,
  tickRecording,
  type AutoPauseSettings,
  type LocationFix,
  type RecordedPoint,
  type RecordingSession,
} from './recordingSession';
import { AUTO_PAUSE_FALLBACK } from './autoPauseFallback';

const T0 = Date.UTC(2026, 11, 14, 6, 0, 0);
const s = (seconds: number): number => T0 + seconds * 1000;

const settings: AutoPauseSettings = { isEnabled: true, ...AUTO_PAUSE_FALLBACK };

/** 0.0001° of latitude is about 11.1 m. */
function fix(seconds: number, northSteps: number, speedMps: number | null = 3): LocationFix {
  return {
    recordedAt: s(seconds),
    lat: 18.4861 + northSteps * 0.0001,
    lon: -69.9312,
    altitudeM: 20,
    accuracyM: 5,
    speedMps,
  };
}

function feed(
  session: RecordingSession,
  fixes: LocationFix[],
  config: AutoPauseSettings = settings,
): { session: RecordingSession; points: RecordedPoint[] } {
  const points: RecordedPoint[] = [];
  let current = session;
  for (const next of fixes) {
    const result = applyLocation(current, next, config);
    current = result.session;
    if (result.point) {
      points.push(result.point);
    }
  }
  return { session: current, points };
}

describe('recording state machine (LLD §5.1)', () => {
  it('goes idle → recording ↔ paused → finished', () => {
    let session = createRecordingSession();
    expect(session.state).toBe('idle');

    session = startRecording(session, s(0));
    expect(session.state).toBe('recording');

    session = pauseRecording(session, s(60));
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'manual' });

    session = resumeRecording(session, s(90));
    expect(session).toMatchObject({ state: 'recording', pauseReason: null, segment: 1 });

    session = finishRecording(session, s(120));
    expect(session).toMatchObject({ state: 'finished', startedAt: s(0), endedAt: s(120) });
  });

  it('ignores transitions that are not allowed from the current state', () => {
    const idle = createRecordingSession();
    expect(pauseRecording(idle, s(1))).toBe(idle);
    expect(resumeRecording(idle, s(1))).toBe(idle);
    expect(finishRecording(idle, s(1))).toBe(idle);

    const recording = startRecording(idle, s(0));
    expect(startRecording(recording, s(5))).toBe(recording);
    expect(resumeRecording(recording, s(5))).toBe(recording);

    const finished = finishRecording(recording, s(10));
    expect(startRecording(finished, s(20))).toBe(finished);
    expect(pauseRecording(finished, s(20))).toBe(finished);
  });

  it('can finish from a pause', () => {
    const paused = pauseRecording(startRecording(createRecordingSession(), s(0)), s(30));
    const finished = finishRecording(paused, s(50));
    expect(finished.state).toBe('finished');
    expect(liveMetrics(finished, s(50)).movingTimeS).toBe(30);
  });
});

describe('points', () => {
  it('numbers every stored point and tags it with the current segment', () => {
    const started = startRecording(createRecordingSession(), s(0));
    const { points } = feed(started, [fix(2, 1), fix(4, 2), fix(6, 3)]);

    expect(points.map((point) => [point.seq, point.segment])).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    expect(points[0]).toMatchObject({ lat: fix(2, 1).lat, accuracyM: 5, altitudeM: 20 });
  });

  it('does not store points while idle, paused or finished', () => {
    const idle = createRecordingSession();
    expect(applyLocation(idle, fix(1, 1), settings).point).toBeNull();

    const paused = pauseRecording(startRecording(idle, s(0)), s(5));
    expect(applyLocation(paused, fix(6, 1, 4), settings).point).toBeNull();

    const finished = finishRecording(paused, s(7));
    expect(applyLocation(finished, fix(8, 2), settings).point).toBeNull();
  });

  it('opens a new segment after each pause and keeps the sequence going', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1), fix(4, 2)]).session;
    session = resumeRecording(pauseRecording(session, s(5)), s(20));
    const { points } = feed(session, [fix(22, 3), fix(24, 4)]);

    expect(points.map((point) => [point.seq, point.segment])).toEqual([
      [2, 1],
      [3, 1],
    ]);
  });
});

describe('live metrics', () => {
  it('adds distance only within a segment, not across a pause', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 0), fix(4, 1), fix(6, 2)]).session;
    const oneStepM = haversineDistanceM(fix(0, 0), fix(0, 1));
    expect(session.distanceM).toBeCloseTo(2 * oneStepM, 6);

    // After the pause the runner reappears 10 steps away: that jump is not distance.
    session = resumeRecording(pauseRecording(session, s(7)), s(30));
    session = feed(session, [fix(32, 12), fix(34, 13)]).session;
    expect(session.distanceM).toBeCloseTo(3 * oneStepM, 6);
  });

  it('counts moving time only while recording', () => {
    let session = startRecording(createRecordingSession(), s(0));
    expect(liveMetrics(session, s(45)).movingTimeS).toBe(45);

    session = pauseRecording(session, s(60));
    expect(liveMetrics(session, s(500)).movingTimeS).toBe(60);

    session = resumeRecording(session, s(600));
    expect(liveMetrics(session, s(630)).movingTimeS).toBe(90);
  });

  it('gives the average pace in seconds per km once there is distance', () => {
    const started = startRecording(createRecordingSession(), s(0));
    expect(liveMetrics(started, s(10)).avgPaceSPerKm).toBeNull();

    const session = { ...started, distanceM: 2000 };
    expect(liveMetrics(session, s(600)).avgPaceSPerKm).toBe(300);
  });

  it('measures a known distance: 1° of latitude is about 111.2 km', () => {
    expect(haversineDistanceM({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111_195, 0);
  });
});

describe('auto-pause', () => {
  it('pauses after the delay below the threshold and does not count the wait as moving time', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1), fix(4, 2)]).session;
    // The runner stops at 4 s: slow fixes from then on.
    session = feed(session, [fix(6, 2, 0.2), fix(10, 2, 0.1), fix(13, 2, 0)]).session;
    expect(session.state).toBe('recording');

    session = applyLocation(session, fix(14, 2, 0), settings).session;
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
    expect(liveMetrics(session, s(14)).movingTimeS).toBe(4);
  });

  it('also pauses on the periodic tick when the OS stops sending fixes', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1), fix(4, 2)]).session;

    session = tickRecording(session, s(13), settings);
    expect(session.state).toBe('recording');

    session = tickRecording(session, s(14), settings);
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
  });

  it('resumes above the resume speed in a new segment that starts with that fix', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1), fix(4, 2)]).session;
    session = tickRecording(session, s(20), settings);

    // 0.8 m/s is above the pause threshold but below the resume one: still paused.
    const slow = applyLocation(session, fix(30, 2, 0.8), settings);
    expect(slow.point).toBeNull();
    expect(slow.session.state).toBe('paused');

    const moving = applyLocation(slow.session, fix(40, 3, 1.2), settings);
    expect(moving.session).toMatchObject({ state: 'recording', segment: 1 });
    expect(moving.point).toMatchObject({ segment: 1, seq: 2 });
    expect(liveMetrics(moving.session, s(50)).movingTimeS).toBe(4 + 10);
  });

  it('derives the speed from the previous point when the OS gives none', () => {
    let session = startRecording(createRecordingSession(), s(0));
    // About 11 m every 2 s: 5.5 m/s, moving.
    session = feed(session, [fix(2, 1, null), fix(4, 2, null)]).session;
    session = tickRecording(session, s(13), settings);
    expect(session.state).toBe('recording');

    // Same place for 10 s: 0 m/s, pauses.
    session = feed(session, [fix(8, 2, null), fix(14, 2, null)]).session;
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
  });

  it('never pauses on its own when auto-pause is off', () => {
    const off = { ...settings, isEnabled: false };
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1, 0), fix(30, 1, 0)], off).session;
    session = tickRecording(session, s(120), off);
    expect(session.state).toBe('recording');
  });

  it('does not resume a manual pause by moving', () => {
    const paused = pauseRecording(startRecording(createRecordingSession(), s(0)), s(10));
    const result = applyLocation(paused, fix(20, 5, 4), settings);
    expect(result.session).toMatchObject({ state: 'paused', pauseReason: 'manual' });
    expect(result.point).toBeNull();
  });

  it('resumes as soon as the runner moves again after a long stop when the OS gives no speed', () => {
    // 0.54 steps of 0.0001° of latitude is about 6 m: 3 m/s with a fix every 2 s.
    const step = 0.54;
    let session = startRecording(createRecordingSession(), s(0));
    for (let k = 1; k <= 30; k += 1) {
      session = applyLocation(session, fix(2 * k, k * step, null), settings).session;
    }
    const stop = 30 * step;

    // Ten-minute stop: the OS sends a fix now and then from the same place.
    for (let t = 62; t <= 660; t += 30) {
      session = applyLocation(session, fix(t, stop, null), settings).session;
    }
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'auto' });

    // Running again at 3 m/s: it must resume within the first few fixes, not ~900 m later.
    let resumedAfterM: number | null = null;
    for (let j = 1; j <= 400 && resumedAfterM === null; j += 1) {
      const next = fix(660 + 2 * j, stop + j * step, null);
      session = applyLocation(session, next, settings).session;
      if (session.state === 'recording') {
        resumedAfterM = haversineDistanceM(fix(0, stop), next);
      }
    }
    expect(resumedAfterM).not.toBeNull();
    expect(resumedAfterM).toBeLessThan(20);
  });

  it('takes the thresholds it is given instead of fixed values', () => {
    const strict = { ...settings, pauseSpeedMps: 2, pauseDelayS: 5 };
    let session = startRecording(createRecordingSession(), s(0));
    // 1.5 m/s is moving with the default 0.5 m/s threshold but slow with 2 m/s.
    session = feed(session, [fix(2, 1, 1.5), fix(5, 2, 1.5)], strict).session;
    expect(session).toMatchObject({ state: 'paused', pauseReason: 'auto' });
  });
});

describe('recovery after a forced close (LLD §5.1)', () => {
  it('pauses a recording session at its last stored point, so dead time is not moving time', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1), fix(4, 2), fix(6, 3)]).session;

    const recovered = interruptRecording(session);
    expect(recovered).toMatchObject({
      state: 'paused',
      pauseReason: 'interrupted',
      pausedAt: s(6),
    });
    // Reopened an hour later: still 6 s of moving time.
    expect(liveMetrics(recovered, s(3600)).movingTimeS).toBe(6);
  });

  it('closes at the start of the span when no point arrived after resuming', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = resumeRecording(pauseRecording(session, s(10)), s(40));

    const recovered = interruptRecording(session);
    expect(recovered).toMatchObject({ pausedAt: s(40) });
    expect(liveMetrics(recovered, s(500)).movingTimeS).toBe(10);
  });

  it('marks a paused session as interrupted without touching its times', () => {
    const paused = pauseRecording(startRecording(createRecordingSession(), s(0)), s(30));
    expect(interruptRecording(paused)).toMatchObject({
      pauseReason: 'interrupted',
      pausedAt: s(30),
    });
  });

  it('does not resume an interrupted session by moving', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = interruptRecording(feed(session, [fix(2, 1)]).session);
    const result = applyLocation(session, fix(100, 5, 4), settings);
    expect(result.point).toBeNull();
    expect(result.session.state).toBe('paused');
  });

  it('resumes in a new segment when the runner chooses to', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = interruptRecording(feed(session, [fix(2, 1)]).session);
    session = resumeRecording(session, s(100));
    expect(session).toMatchObject({ state: 'recording', segment: 1, pauseReason: null });
  });

  it('finishes at the moment the app died, not when the runner chooses to finish', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = interruptRecording(feed(session, [fix(2, 1), fix(8, 2)]).session);
    expect(finishRecording(session, s(7200))).toMatchObject({ state: 'finished', endedAt: s(8) });
  });

  it('leaves idle and finished sessions as they are', () => {
    const idle = createRecordingSession();
    expect(interruptRecording(idle)).toBe(idle);
    const finished = finishRecording(startRecording(idle, s(0)), s(5));
    expect(interruptRecording(finished)).toBe(finished);
  });
});

describe('a gap cut without pausing (CTZ-33, D-93)', () => {
  it('closes the segment at its last point and opens the next one at the first fix after it', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1), fix(6, 2)]).session;
    const before = session.distanceM;

    const cut = splitAtGap(session, s(300), 'process_restart');
    expect(cut).toMatchObject({
      state: 'recording',
      pauseReason: null,
      segment: 1,
      spanStartedAt: s(300),
      pausedAt: null,
      lastPoint: null,
      gaps: [{ afterSeq: 1, fromAt: s(6), toAt: s(300), reason: 'process_restart' }],
    });
    // The gap is neither moving time nor distance: 6 s before it, 4 s after it.
    const { session: after, points } = feed(cut, [fix(300, 80), fix(304, 81)]);
    expect(points.map((point) => point.segment)).toEqual([1, 1]);
    expect(after.distanceM - before).toBeCloseTo(haversineDistanceM(fix(300, 80), fix(304, 81)));
    expect(liveMetrics(after, s(304)).movingTimeS).toBe(10);
  });

  it('keeps the segment when it had no point yet, and the gap starts with the span', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = resumeRecording(pauseRecording(session, s(10)), s(40));

    const cut = splitAtGap(session, s(100), 'process_restart');
    expect(cut).toMatchObject({ segment: 1, spanStartedAt: s(100) });
    expect(cut.gaps).toEqual([
      { afterSeq: null, fromAt: s(40), toAt: s(100), reason: 'process_restart' },
    ]);
    expect(liveMetrics(cut, s(100)).movingTimeS).toBe(10);
  });

  it('adds to the gaps already cut, oldest first', () => {
    let session = startRecording(createRecordingSession(), s(0));
    session = feed(session, [fix(2, 1)]).session;
    session = feed(splitAtGap(session, s(100), 'process_restart'), [fix(100, 9)]).session;

    const cut = splitAtGap(session, s(200), 'process_restart');
    expect(cut.gaps?.map((gap) => [gap.fromAt, gap.toAt])).toEqual([
      [s(2), s(100)],
      [s(100), s(200)],
    ]);
    expect(cut.segment).toBe(2);
  });

  it('leaves a session that is not recording as it is', () => {
    const paused = pauseRecording(startRecording(createRecordingSession(), s(0)), s(30));
    expect(splitAtGap(paused, s(100), 'process_restart')).toBe(paused);
    const idle = createRecordingSession();
    expect(splitAtGap(idle, s(100), 'process_restart')).toBe(idle);
  });

  it('a session stored before gaps existed has none', () => {
    expect(createRecordingSession().gaps).toBeUndefined();
  });
});

describe('auto-pause fallback', () => {
  it('matches LLD §5.1: below 0.5 m/s for 10 s pauses, above 1 m/s resumes', () => {
    expect(AUTO_PAUSE_FALLBACK).toEqual({ pauseSpeedMps: 0.5, pauseDelayS: 10, resumeSpeedMps: 1 });
  });
});

describe('what the server accepts and a locked screen (CTZ-33 review)', () => {
  const started = () => startRecording(createRecordingSession(), s(0));

  it('never ends before its last point when the app dies during an automatic pause', () => {
    const slow = [fix(9, 3, 0.1), fix(13, 3, 0.1), fix(17, 3, 0.1)];
    const run = feed(started(), [fix(2, 1), fix(4, 2), fix(6, 3), ...slow]);
    expect(run.session).toMatchObject({ pauseReason: 'auto', pausedAt: s(6) });

    const done = finishRecording(interruptRecording(run.session), s(600));
    expect(done.endedAt).toBe(run.points.at(-1)!.recordedAt);
    expect(liveMetrics(done, s(600)).movingTimeS).toBe(6);
  });

  it('ignores a cached fix from before the run started', () => {
    const session = started();
    expect(applyLocation(session, fix(-5, 0), settings)).toEqual({ session, point: null });
  });

  it('pauses a stop that only shows as a gap, and resumes in a new segment', () => {
    const { session, points } = feed(started(), [fix(2, 1), fix(4, 2), fix(304, 3), fix(306, 4)]);
    expect(points.map((point) => point.segment)).toEqual([0, 0, 1, 1]);
    // 4 s before the stop and 2 s after it, not 306.
    expect(liveMetrics(session, s(306)).movingTimeS).toBe(6);
  });

  it('keeps a gap with real progress in the run: the signal was lost, not the runner', () => {
    const { session, points } = feed(started(), [fix(2, 1), fix(4, 2), fix(64, 17)]);
    expect(points.map((point) => point.segment)).toEqual([0, 0, 0]);
    expect(liveMetrics(session, s(64)).movingTimeS).toBe(64);
  });

  it('does not close a gap when the runner turned auto-pause off', () => {
    const off = { ...settings, isEnabled: false };
    const { points } = feed(started(), [fix(2, 1), fix(304, 2)], off);
    expect(points.map((point) => point.segment)).toEqual([0, 0]);
  });
});
