/**
 * In-memory `RecordingStore` for tests and for screens before the SQLite version exists. It keeps
 * copies, never the caller's objects, so it behaves like a real store: changing a session after
 * saving it does not change what was saved.
 */
import type {
  AutoPauseSettings,
  RecordedPoint,
  RecordingSession,
} from '@/recording/recordingSession';

import { RecordingStoreError, type RecordingStore, type StoredRecording } from './recordingStore';

type Entry = { stored: StoredRecording; points: RecordedPoint[] };

function copySession(session: RecordingSession): RecordingSession {
  return {
    ...session,
    lastPoint: session.lastPoint ? { ...session.lastPoint } : null,
    lastFixWhilePaused: session.lastFixWhilePaused ? { ...session.lastFixWhilePaused } : null,
  };
}

function copyAutoPause(autoPause: AutoPauseSettings): AutoPauseSettings {
  return { ...autoPause };
}

function copyStored(stored: StoredRecording): StoredRecording {
  return {
    ...stored,
    session: copySession(stored.session),
    autoPause: copyAutoPause(stored.autoPause),
  };
}

export function createMemoryRecordingStore(): RecordingStore {
  const entries = new Map<string, Entry>();

  /** The entry a write may change: it exists, is not finished and is at the expected version. */
  function writableEntry(clientId: string, expectedVersion: number): Entry {
    const entry = entries.get(clientId);
    if (!entry) {
      throw new RecordingStoreError(`No recording with clientId ${clientId}`, 'not_found');
    }
    if (entry.stored.session.state === 'finished') {
      throw new RecordingStoreError(`Recording ${clientId} is already finished`, 'finished');
    }
    if (entry.stored.version !== expectedVersion) {
      throw new RecordingStoreError(
        `Recording ${clientId} is at version ${entry.stored.version}, not ${expectedVersion}`,
        'stale',
      );
    }
    return entry;
  }

  function store(entry: Entry, session: RecordingSession, now: number): number {
    const version = entry.stored.version + 1;
    // The auto-pause settings stay as `create` stored them.
    entry.stored = { ...entry.stored, session: copySession(session), updatedAt: now, version };
    return version;
  }

  return {
    create(clientId, userId, session, autoPause, now) {
      if (entries.has(clientId)) {
        throw new RecordingStoreError(`Recording ${clientId} already exists`, 'already_exists');
      }
      entries.set(clientId, {
        stored: {
          clientId,
          userId,
          session: copySession(session),
          autoPause: copyAutoPause(autoPause),
          updatedAt: now,
          version: 0,
        },
        points: [],
      });
    },

    appendPoint(clientId, point, session, expectedVersion, now) {
      const entry = writableEntry(clientId, expectedVersion);
      if (point.seq !== entry.points.length) {
        throw new RecordingStoreError(
          `Expected seq ${entry.points.length}, got ${point.seq}`,
          'out_of_order',
        );
      }
      // Both writes happen together, as the SQLite version does in one transaction.
      entry.points.push({ ...point });
      return store(entry, session, now);
    },

    saveSession(clientId, session, expectedVersion, now) {
      return store(writableEntry(clientId, expectedVersion), session, now);
    },

    get(clientId) {
      const entry = entries.get(clientId);
      return entry ? copyStored(entry.stored) : null;
    },

    listPoints(clientId) {
      return (entries.get(clientId)?.points ?? []).map((point) => ({ ...point }));
    },

    findUnfinished(userId) {
      let latest: StoredRecording | null = null;
      for (const { stored } of entries.values()) {
        const { state } = stored.session;
        if (
          (state === 'recording' || state === 'paused') &&
          (userId === null || stored.userId === userId) &&
          (!latest || stored.updatedAt > latest.updatedAt)
        ) {
          latest = stored;
        }
      }
      return latest ? copyStored(latest) : null;
    },

    remove(clientId) {
      entries.delete(clientId);
    },
  };
}
