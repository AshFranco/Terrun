/**
 * Local storage of the run being recorded (CTZ-33, LLD §5.1). Every GPS point is written as soon
 * as it arrives, together with the session it updated, so a forced close never loses points and
 * the session can be rebuilt on reopen.
 *
 * This is the interface only. `createMemoryRecordingStore` implements it for tests; the SQLite
 * version (D-68) implements the same contract and must pass `recordingStore.contract.ts`.
 *
 * The API is synchronous on purpose: expo-sqlite's synchronous calls make "written before the
 * next fix arrives" a guarantee instead of a race.
 *
 * Every write names the version it was computed from (optimistic concurrency). If another writer
 * stored something in between, the write fails with `stale` and stores nothing: the caller reads
 * the recording again, applies its fix or action to the fresh session and retries once.
 */
import type {
  AutoPauseSettings,
  RecordedPoint,
  RecordingSession,
} from '@/recording/recordingSession';

export type StoredRecording = {
  /** UUID generated on the phone; the same id goes to `POST /activities` (rule 6: no duplicates). */
  clientId: string;
  /** Who recorded it. The phone may change accounts; a run is only shown and uploaded as its owner. */
  userId: string;
  /** The latest snapshot of the state machine. */
  session: RecordingSession;
  /**
   * Auto-pause thresholds and the runner's preference, copied when the run starts and fixed for
   * the whole run: the location task reads them here, without the network or React Query. A
   * change in the middle of a run counts from the next one.
   */
  autoPause: AutoPauseSettings;
  /** When the snapshot was written (ms since epoch). */
  updatedAt: number;
  /** Write counter: 0 after `create`, plus one on every `appendPoint` or `saveSession`. */
  version: number;
};

export type RecordingStoreErrorCode =
  'already_exists' | 'not_found' | 'finished' | 'out_of_order' | 'stale';

export class RecordingStoreError extends Error {
  constructor(
    message: string,
    readonly code: RecordingStoreErrorCode,
  ) {
    super(message);
    this.name = 'RecordingStoreError';
  }
}

export type RecordingStore = {
  /**
   * Stores a new session at version 0 with its owner and auto-pause settings, which no later write
   * changes.
   * Fails with `already_exists` if the clientId is taken.
   */
  create(
    clientId: string,
    userId: string,
    session: RecordingSession,
    autoPause: AutoPauseSettings,
    now: number,
  ): void;

  /**
   * Stores a point and the session it produced, atomically: either both are written or neither.
   * Returns the new version. Fails, in this order, with `not_found`, with `finished` once the
   * session was finished, with `stale` if the stored version is not `expectedVersion`, and with
   * `out_of_order` if `point.seq` is not the next sequence number.
   */
  appendPoint(
    clientId: string,
    point: RecordedPoint,
    session: RecordingSession,
    expectedVersion: number,
    now: number,
  ): number;

  /**
   * Stores a state change without a point (pause, resume, auto-pause, finish) and returns the new
   * version. Fails with `not_found`, `finished` or `stale`, like `appendPoint`.
   */
  saveSession(
    clientId: string,
    session: RecordingSession,
    expectedVersion: number,
    now: number,
  ): number;

  get(clientId: string): StoredRecording | null;

  /** Points of a session in `seq` order. */
  listPoints(clientId: string): RecordedPoint[];

  /**
   * The session left recording or paused, if any: what a forced close leaves behind. With more
   * than one (it should not happen), the most recently updated. Screens pass the signed-in user;
   * only the location task passes null, for the run in progress whoever started it.
   */
  findUnfinished(userId: string | null): StoredRecording | null;

  /** Deletes a session and its points (discarded run, or uploaded in CTZ-34). No version check. */
  remove(clientId: string): void;
};
