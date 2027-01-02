import type { PublicSettings } from '@/api';

import { AUTO_PAUSE_FALLBACK } from './autoPauseFallback';
import type { AutoPauseSettings } from './recordingSession';

/** A threshold the session can use: a finite number above zero. */
function isUsableThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function pick(live: unknown, fallback: number): number {
  return isUsableThreshold(live) ? live : fallback;
}

/**
 * Auto-pause thresholds for a run. The live values from GET /settings/public (`activity`) win;
 * without settings (no network, not loaded yet) the three come from `AUTO_PAUSE_FALLBACK`. A live
 * value that is missing, not finite or not above zero falls back on its own, so one bad row does
 * not discard the other two.
 *
 * `isEnabled` is the runner's preference (`user_preference.is_auto_pause_enabled`), never the server's.
 */
export function resolveAutoPauseSettings(
  settings: PublicSettings | undefined,
  isEnabled: boolean,
): AutoPauseSettings {
  const activity = settings?.activity;
  return {
    isEnabled,
    pauseSpeedMps: pick(activity?.autoPauseSpeedMps, AUTO_PAUSE_FALLBACK.pauseSpeedMps),
    pauseDelayS: pick(activity?.autoPauseDelayS, AUTO_PAUSE_FALLBACK.pauseDelayS),
    resumeSpeedMps: pick(activity?.autoResumeSpeedMps, AUTO_PAUSE_FALLBACK.resumeSpeedMps),
  };
}
