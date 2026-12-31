import { t } from '@/i18n';
import type { RecordingStore, StoredRecording } from '@/storage/recordingStore';
import { formatEsDoNumber } from '@/utils/formatMetrics';

import { haversineDistanceM, liveMetrics, type RecordedPoint } from './recordingSession';

/**
 * Voice cues of the tracker (CTZ-78, RF-15, LLD §5.1): every `voiceCueIntervalM` of the live
 * distance the phone says the distance, the moving time and the pace of the last interval.
 *
 * The location task decides them, so they also work with the screen locked and without a network:
 * the runner's preference is copied into the run when it starts, like auto-pause. A cue is due
 * when a batch takes the stored distance past a mark. The distance before the batch comes from the
 * store, so a mark is said once even if Android restarts the process in between.
 */
export type VoiceCue = {
  /** The mark just passed, in metres. */
  distanceM: number;
  movingTimeS: number;
  /** Pace of the last interval in seconds per km, or null if the points cannot tell. */
  intervalPaceSPerKm: number | null;
};

const METERS_PER_KILOMETER = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
/** The API allows two decimals in `voiceCueIntervalKm`. */
const MAX_DISTANCE_DECIMALS = 2;

/** The interval to store in the run, or null with the cues off or an interval that makes no sense. */
export function toVoiceCueIntervalM(
  preferences: { isVoiceCuesEnabled: boolean; voiceCueIntervalKm: number } | undefined,
): number | null {
  if (!preferences?.isVoiceCuesEnabled) {
    return null;
  }
  const intervalM = Math.round(preferences.voiceCueIntervalKm * METERS_PER_KILOMETER);
  return Number.isFinite(intervalM) && intervalM > 0 ? intervalM : null;
}

/** The last mark between two distances, or null if none was passed. */
export function passedMarkM(
  beforeM: number,
  afterM: number,
  intervalM: number | null | undefined,
): number | null {
  if (!intervalM || intervalM <= 0) {
    return null;
  }
  const marksAfter = Math.floor(afterM / intervalM);
  return marksAfter > Math.floor(beforeM / intervalM) ? marksAfter * intervalM : null;
}

/**
 * Pace between `markM - intervalM` and `markM`, from the stored points. Only legs inside a segment
 * count, like the live distance, so a pause adds neither metres nor seconds. The moment of each
 * mark is interpolated inside its leg.
 */
export function intervalPaceSPerKm(
  points: readonly RecordedPoint[],
  markM: number,
  intervalM: number,
): number | null {
  const startM = markM - intervalM;
  let coveredM = 0;
  let movingMs = 0;
  let startMs: number | null = startM <= 0 ? 0 : null;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]!;
    const to = points[index]!;
    if (from.segment !== to.segment) {
      continue;
    }
    const legM = haversineDistanceM(from, to);
    const legMs = to.recordedAt - from.recordedAt;
    const momentOf = (distanceM: number) =>
      movingMs + (legM > 0 ? ((distanceM - coveredM) / legM) * legMs : legMs);
    if (startMs === null && coveredM + legM >= startM) {
      startMs = momentOf(startM);
    }
    if (startMs !== null && coveredM + legM >= markM) {
      const seconds = (momentOf(markM) - startMs) / 1000;
      return seconds > 0 ? seconds / (intervalM / METERS_PER_KILOMETER) : null;
    }
    coveredM += legM;
    movingMs += legMs;
  }
  return null;
}

/** The cue the last batch made due, comparing the run before it with the stored one. */
export function dueVoiceCue(before: StoredRecording, store: RecordingStore): VoiceCue | null {
  const after = store.get(before.clientId);
  if (!after) {
    return null;
  }
  const intervalM = after.session.voiceCueIntervalM;
  const distanceM = passedMarkM(before.session.distanceM, after.session.distanceM, intervalM);
  if (distanceM === null || !intervalM) {
    return null;
  }
  const at = after.session.lastPointAt ?? after.updatedAt;
  return {
    distanceM,
    movingTimeS: liveMetrics(after.session, at).movingTimeS,
    intervalPaceSPerKm: intervalPaceSPerKm(store.listPoints(before.clientId), distanceM, intervalM),
  };
}

function unit(count: number, name: 'hour' | 'minute' | 'second'): string {
  return t(`run.voice.${name}${count === 1 ? 'One' : 'Many'}`, { count });
}

/** A duration in words, without zero parts: `3725` → "1 hora, 2 minutos y 5 segundos". */
export function speakDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((seconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  const parts = [
    ...(hours > 0 ? [unit(hours, 'hour')] : []),
    ...(minutes > 0 ? [unit(minutes, 'minute')] : []),
    ...(rest > 0 ? [unit(rest, 'second')] : []),
  ];
  if (parts.length === 0) {
    return unit(0, 'second');
  }
  const last = parts.pop()!;
  return parts.length > 0 ? t('run.voice.join', { first: parts.join(', '), last }) : last;
}

function speakDistance(distanceM: number): string {
  const km = distanceM / METERS_PER_KILOMETER;
  if (km === 1) {
    return t('run.voice.kilometerOne');
  }
  const decimals = [0, 1, MAX_DISTANCE_DECIMALS].find(
    (count) => Number(km.toFixed(count)) === Number(km.toFixed(MAX_DISTANCE_DECIMALS)),
  );
  return t('run.voice.kilometerMany', {
    count: formatEsDoNumber(km, decimals ?? MAX_DISTANCE_DECIMALS),
  });
}

/** What the phone says, in Spanish. Without a pace it only says the distance and the time. */
export function voiceCueText(cue: VoiceCue): string {
  const params = { distance: speakDistance(cue.distanceM), time: speakDuration(cue.movingTimeS) };
  return cue.intervalPaceSPerKm === null
    ? t('run.voice.cueWithoutPace', params)
    : t('run.voice.cue', { ...params, pace: speakDuration(cue.intervalPaceSPerKm) });
}
