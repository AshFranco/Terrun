/**
 * Fallback for the longest gap the run bridges in the same segment after Android brings the app's
 * process back while the runner is away from the screen (CTZ-33, D-93). A longer gap cuts the
 * segment (`splitAtGap`); with the app on screen the run is interrupted instead.
 *
 * Provisional: there is no live setting for it yet, and the value waits for the A21s
 * measurements (`am crash`, restart delays). 15 s covers Android's first service restart (1 s),
 * one quick repeat (4 s), loading the JS bundle and a fix every 2 s.
 */
export const RECOVERY_MAX_GAP_FALLBACK_S = 15;
