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

/**
 * Whether Android brings the foreground service back when it restarts the app's process after a
 * crash, so a run away from the screen keeps recording properly (CTZ-33, D-93). Measured true on
 * an Android 17 emulator; pending on the A21s (Android 12). If it turns out false, set it to false:
 * then a run a dead runtime left is interrupted whenever the app is away from the screen too,
 * because without the service the points would barely arrive.
 */
export const RECOVERY_SERVICE_SURVIVES_RESTART = true;
