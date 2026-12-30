import type { AutoPauseSettings } from './recordingSession';

/**
 * Fallback auto-pause thresholds, used until the app has the live values and for any live value
 * that is not usable (`resolveAutoPauseSettings`). These are the only place they live in the app code.
 *
 * Source: LLD §5.1 "Auto-pausa": below 0.5 m/s for 10 s → pause; above 1 m/s → resume. All
 * three are `system_setting` rows (LLD §2, v1.33) served by GET /settings/public under
 * `activity`; the live values win over these:
 * - `pauseSpeedMps`: `activity.auto_pause_speed_mps` → `autoPauseSpeedMps`.
 * - `pauseDelayS`: `activity.auto_pause_delay_s` → `autoPauseDelayS`.
 * - `resumeSpeedMps`: `activity.auto_resume_speed_mps` → `autoResumeSpeedMps`.
 *
 * Whether auto-pause is on is the runner's choice (`user_preference.is_auto_pause_enabled`),
 * so it is not part of the fallback.
 */
export const AUTO_PAUSE_FALLBACK: Readonly<Omit<AutoPauseSettings, 'isEnabled'>> = {
  pauseSpeedMps: 0.5,
  pauseDelayS: 10,
  resumeSpeedMps: 1,
};
