/**
 * In-memory `RecordingStore` for tests and for screens before the SQLite version exists. It keeps
 * copies, never the caller's objects, so it behaves like a real store: changing a session after
 * saving it does not change what was saved.
 */
import type { RecordedPoint, RecordingSession } from '@/recording/recordingSession';

import { RecordingStoreError, type RecordingStore, type StoredRecording } from './recordingStore';

type Entry = { stored: StoredRecording; points: RecordedPoint[] };

function copySession(session: RecordingSession): RecordingSession {
  return { ...session, lastPoint: session.lastPoint ? { ...session.lastPoint } : null };
}

function copyStored(stored: StoredRecording): StoredRecording {
  return { ...stored, session: copySession(stored.session) };
}

export function createMemoryRecordingStore(): RecordingStore {
  const entries = new Map<string, Entry>();

  function entryFor(clientId: string): Entry {
    const entry = entries.get(clientId);
    if (!entry) {
      throw new RecordingStoreError(`No recording with clientId ${clientId}`, 'not_found');
    }
    if (entry.stored.session.state === 'finished') {
      throw new RecordingStoreError(`Recording ${clientId} is already finished`, 'finished');
    }
    return entry;
  }

  return {
    create(clientId, session, now) {
      if (entries.has(clientId)) {
        throw new RecordingStoreError(`Recording ${clientId} already exists`, 'already_exists');
      }
      entries.set(clientId, {
        stored: { clientId, session: copySession(session), updatedAt: now },
        points: [],
      });
    },

    appendPoint(clientId, point, session, now) {
      const entry = entryFor(clientId);
      if (point.seq !== entry.points.length) {
        throw new RecordingStoreError(
          `Expected seq ${entry.points.length}, got ${point.seq}`,
          'out_of_order',
        );
      }
      // Both writes happen together, as the SQLite version does in one transaction.
      entry.points.push({ ...point });
      entry.stored = { clientId, session: copySession(session), updatedAt: now };
    },

    saveSession(clientId, session, now) {
      const entry = entryFor(clientId);
      entry.stored = { clientId, session: copySession(session), updatedAt: now };
    },

    get(clientId) {
      const entry = entries.get(clientId);
      return entry ? copyStored(entry.stored) : null;
    },

    listPoints(clientId) {
      return (entries.get(clientId)?.points ?? []).map((point) => ({ ...point }));
    },

    findUnfinished() {
      let latest: StoredRecording | null = null;
      for (const { stored } of entries.values()) {
        const { state } = stored.session;
        if (
          (state === 'recording' || state === 'paused') &&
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
