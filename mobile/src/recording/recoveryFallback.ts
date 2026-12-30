/**
 * Longest gap, in seconds, that a run a dead JS runtime left bridges in the same segment (CTZ-33,
 * D-93): up to this many seconds (`<=`) between the last point and the new one the run goes on;
 * a longer gap away from the screen cuts the segment (`splitAtGap`), and on screen, as after a
 * forced stop, the run is interrupted (`decideFirstWrite`).
 *
 * Exception to rule 4 of §8 of the team guide and rule 1 of §3 of the development standards (game
 * numbers come from `system_setting`): this value stays in the code, only in this file. It changes
 * the official distance, because the server adds no distance between segments. Reason: the
 * location task has no network, and a new key in `/settings/public` needs backend, migration and
 * contract changes days before the 6/1 freeze. Provisional (Diana, #247, 29/12: «valor
 * provisional»); moving it to `/settings/public` is evaluated after 6/1.
 */
export const RECOVERY_MAX_GAP_S = 60;

/**
 * Longest time, in seconds, from the start of the JS runtime to the app's first `active` that
 * counts as the runner opening the app (CTZ-33, D-93, cold start rule of Ashley, #247, 30/12).
 * When a new runtime's first write cut a segment away from the screen (or kept an auto-pause)
 * after a gap longer than `RECOVERY_MAX_GAP_S`, the first `active` decides once: up to this many
 * seconds (`<=`) the run is interrupted with «Tu carrera quedó en pausa»; later, Android relaunched
 * the app and the run goes on (`resolveColdStart`).
 *
 * Provisional estimate, not measured: how long the A21s takes to reach `active` after a cold start
 * is still to be measured and written in D-93. Same exception as `RECOVERY_MAX_GAP_S`: it stays in
 * the code, only in this file.
 */
export const RECOVERY_COLD_START_MAX_S = 10;
