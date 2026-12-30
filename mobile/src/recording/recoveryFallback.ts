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
