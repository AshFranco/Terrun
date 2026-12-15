import type { AutoPauseSettings } from './recordingSession';

/**
 * Fallback auto-pause thresholds, used only until the app has the live values. These are
 * the only place they live in the app code.
 *
 * Source: LLD §5.1 "Auto-pausa": below 0.5 m/s for 10 s → pause; above 1 m/s → resume.
 * - `pauseSpeedMps` is `activity.auto_pause_speed_mps` (LLD §2, system_setting), served by
 *   GET /settings/public as `activity.autoPauseSpeedMps`; the live value wins over this one.
 * - `pauseDelayS` and `resumeSpeedMps` have no system_setting yet; Ashley decides whether
 *   they become one.
 *
 * Whether auto-pause is on is the runner's choice (`user_preference.is_auto_pause_enabled`),
 * so it is not part of the fallback.
 */
export const AUTO_PAUSE_FALLBACK: Readonly<Omit<AutoPauseSettings, 'isEnabled'>> = {
  pauseSpeedMps: 0.5,
  pauseDelayS: 10,
  resumeSpeedMps: 1,
};
