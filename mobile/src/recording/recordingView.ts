import type { LocationPermissionSnapshot } from '@/onboarding/locationPermissions';
import type { StoredRecording } from '@/storage/recordingStore';

import {
  liveMetrics,
  tickRecording,
  type AutoPauseSettings,
  type LiveMetrics,
  type RecordingSession,
} from './recordingSession';

/**
 * What P-08 shows (CTZ-33, P-08 v3.1 approved by Diana in #247). Each kind comes from stored data:
 * - `checking`: the location permission is still being read.
 * - `ready` (state 1), `noPermission` (state 6) and `servicesDisabled`: no unfinished run; the
 *   permission is granted, missing, or the phone's GPS is off.
 * - `searching` (state 5): recording with no point yet in the segment (from Start or Resume to the
 *   first point), or with the phone's GPS off in the middle of a run.
 * - `recording` (2), `paused` (3), `autoPaused` (4) and `recovered` (7): the stored session, with
 *   pause reasons `manual`, `auto` and `interrupted`. State 8 (confirm the end) is the dialog.
 */
export type RunViewKind =
  | 'checking'
  | 'ready'
  | 'noPermission'
  | 'servicesDisabled'
  | 'searching'
  | 'recording'
  | 'paused'
  | 'autoPaused'
  | 'recovered';

export type RunView = {
  kind: RunViewKind;
  /** The unfinished run shown, or null when there is none. */
  clientId: string | null;
  metrics: LiveMetrics;
};

const NO_METRICS: LiveMetrics = { distanceM: 0, movingTimeS: 0, avgPaceSPerKm: null };

function isActive(session: RecordingSession): boolean {
  return session.state === 'recording' || session.state === 'paused';
}

/**
 * The session as of `now`, with auto-pause applied as the location task will store it. With the
 * screen open and the runner stopped, the OS sends no fix (5 m filter), so the stored session
 * stays `recording` until the next one; the task then closes the pause at the same moment
 * (`pauseForSilentStop`). Before the first point of a segment there is nothing to compare with,
 * so a slow GPS fix at the start never shows as an automatic pause.
 */
export function settleSession(
  session: RecordingSession,
  now: number,
  autoPause: AutoPauseSettings,
): RecordingSession {
  return session.lastPoint ? tickRecording(session, now, autoPause) : session;
}

export function deriveRunView(
  recording: StoredRecording | null,
  permission: LocationPermissionSnapshot,
  now: number,
): RunView {
  if (!recording || !isActive(recording.session)) {
    return { kind: idleKind(permission), clientId: null, metrics: NO_METRICS };
  }
  const session = settleSession(recording.session, now, recording.autoPause);
  return {
    kind: activeKind(session, permission),
    clientId: recording.clientId,
    metrics: liveMetrics(session, now),
  };
}

function idleKind(permission: LocationPermissionSnapshot): RunViewKind {
  switch (permission.level) {
    case 'checking':
      return 'checking';
    case 'granted':
      return 'ready';
    case 'services_disabled':
      return 'servicesDisabled';
    default:
      return 'noPermission';
  }
}

function activeKind(
  session: RecordingSession,
  permission: LocationPermissionSnapshot,
): RunViewKind {
  if (session.state === 'recording') {
    return session.lastPoint === null || permission.level === 'services_disabled'
      ? 'searching'
      : 'recording';
  }
  if (session.pauseReason === 'auto') {
    return 'autoPaused';
  }
  return session.pauseReason === 'interrupted' ? 'recovered' : 'paused';
}
