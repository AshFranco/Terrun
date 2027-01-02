import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { feedQueryKey, myActivitiesQueryKey } from '@/api';
import { useSessionStore } from '@/state';

import { computeBackoffMs } from './uploadPolicy';
import type { ActivityUploadQueue } from './uploadQueueRunner';
import type { UploadQueueEntry } from './uploadTypes';

/**
 * Invalidates React Query caches affected when a queued activity lands on the server
 * (`P-10` history, `P-15` profile/stats/XP, `P-07` zones, `P-14` feed).
 */
export async function invalidateCachesAfterActivityUpload(
  qc: Pick<ReturnType<typeof useQueryClient>, 'invalidateQueries'>,
): Promise<void> {
  await Promise.all([
    qc.invalidateQueries({ queryKey: myActivitiesQueryKey }),
    qc.invalidateQueries({ queryKey: ['me'] }),
    qc.invalidateQueries({ queryKey: ['zones'] }),
    qc.invalidateQueries({ queryKey: feedQueryKey }),
  ]);
}

/** A general SQLite error must not take the screen down: the next queue change reads again. */
function listOrEmpty(queue: ActivityUploadQueue, userId: string): UploadQueueEntry[] {
  try {
    return queue.listForUser(userId);
  } catch {
    return [];
  }
}

/**
 * Subscribes a screen to the signed-in runner's pending/failed uploads without exposing another
 * account's runs (`D-86`).
 */
export function usePendingUploads(queue: ActivityUploadQueue | null): {
  entries: UploadQueueEntry[];
  retryNow: () => void;
  discardFailed: (clientId: string) => void;
} {
  const status = useSessionStore((state) => state.status);
  const userId = useSessionStore((state) => state.user?.id ?? null);
  const activeUserId = status === 'authenticated' ? userId : null;

  const [entries, setEntries] = useState<UploadQueueEntry[]>(() =>
    queue && activeUserId ? listOrEmpty(queue, activeUserId) : [],
  );

  useEffect(() => {
    if (!queue || !activeUserId) {
      setEntries([]);
      return undefined;
    }

    const sync = () => {
      setEntries(listOrEmpty(queue, activeUserId));
    };

    sync();
    return queue.subscribe(sync);
  }, [activeUserId, queue]);

  const retryNow = useCallback(() => {
    if (!queue || !activeUserId) {
      return;
    }
    queue.retryNowForUser(activeUserId).catch(() => {
      // The lifecycle hook retries with its own wait.
    });
  }, [activeUserId, queue]);

  const discardFailed = useCallback(
    (clientId: string) => {
      if (!queue || !activeUserId) {
        return;
      }
      queue.discardFailedForUser(clientId, activeUserId);
    },
    [activeUserId, queue],
  );

  return { entries, retryNow, discardFailed };
}

/**
 * Keeps the upload queue draining automatically while the runner is signed in (`CTZ-34 2/2`, `RF-16`):
 * - Flushes when the authenticated session becomes active.
 * - Flushes whenever the app returns to foreground (`AppState` → `'active'`, e.g. after disabling
 *   Airplane Mode).
 * - Schedules a single timer for the earliest pending exponential-backoff deadline (`5 s → 30 s →
 *   2 min → 10 min`) and cleans it up on sign-out or unmount.
 */
export function useUploadQueueLifecycle(
  queue: ActivityUploadQueue | null,
  options?: { now?: () => number },
): void {
  const status = useSessionStore((state) => state.status);
  const userId = useSessionStore((state) => state.user?.id ?? null);
  const activeUserId = status === 'authenticated' ? userId : null;
  const nowRef = useRef(options?.now ?? (() => Date.now()));
  nowRef.current = options?.now ?? (() => Date.now());

  useEffect(() => {
    if (!queue || !activeUserId) {
      return undefined;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let consecutiveErrors = 0;

    const clearScheduledTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const scheduleAfterDelay = (delayMs: number) => {
      clearScheduledTimer();
      if (disposed) {
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        void runFlush();
      }, delayMs);
    };

    const scheduleNextRetry = () => {
      clearScheduledTimer();
      if (disposed) {
        return;
      }

      let nextAttemptAt: number | null;
      try {
        nextAttemptAt = queue.getNextAttemptAtForUser(activeUserId);
      } catch {
        // General SQLite error while inspecting the queue: wait with exponential backoff instead
        // of throwing synchronously or spinning at 0 ms.
        const attempts = consecutiveErrors > 0 ? consecutiveErrors : (consecutiveErrors = 1);
        scheduleAfterDelay(computeBackoffMs(attempts));
        return;
      }

      if (nextAttemptAt === null) {
        return;
      }

      const rawDelayMs = Math.max(0, nextAttemptAt - nowRef.current());
      const minFailureWaitMs = consecutiveErrors > 0 ? computeBackoffMs(consecutiveErrors) : 0;
      scheduleAfterDelay(Math.max(rawDelayMs, minFailureWaitMs));
    };

    const runFlush = () =>
      queue
        .flushForUser(activeUserId)
        .then(() => {
          consecutiveErrors = 0;
        })
        .catch(() => {
          // Capture unexpected storage rejections so they never become unhandled rejections and
          // never re-trigger immediately at 0 ms.
          consecutiveErrors += 1;
        })
        .finally(() => {
          if (!disposed) {
            scheduleNextRetry();
          }
        });

    const unsubscribe = queue.subscribe(() => {
      if (consecutiveErrors === 0) {
        scheduleNextRetry();
      }
    });

    const appStateSubscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          void runFlush();
        }
      },
    );

    void runFlush();

    return () => {
      disposed = true;
      clearScheduledTimer();
      unsubscribe();
      appStateSubscription.remove();
    };
  }, [activeUserId, queue]);
}
