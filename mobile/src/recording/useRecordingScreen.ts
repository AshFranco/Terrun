import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import {
  CHECKING_PERMISSION_SNAPSHOT,
  type LocationPermissionSnapshot,
} from '@/onboarding/locationPermissions';
import type { NotificationPermissionLevel } from '@/onboarding/notificationPermission';
import type { StoredRecording } from '@/storage/recordingStore';

import {
  finishRun,
  pauseRun,
  recoverRun,
  restartForegroundService,
  resumeRun,
  startRun,
  type RecordingActionDependencies,
} from './recordingActions';
import type { AutoPauseSettings } from './recordingSession';
import { deriveRunView, type RunView } from './recordingView';

/** What P-08 needs from the app; the tests pass fakes (memory store, fake location updates). */
export type RecordScreenDependencies = RecordingActionDependencies & {
  readPermission: () => Promise<LocationPermissionSnapshot>;
  readNotificationPermission: () => Promise<NotificationPermissionLevel>;
};

export type UseRecordingScreenOptions = {
  /** The signed-in runner; without one nothing starts (D-86). */
  userId: string | null;
  /** Copied into the run when it starts; the task reads that copy (D-86). */
  autoPause: AutoPauseSettings;
  dependencies: RecordScreenDependencies;
  /** The run was saved as finished (CTZ-34 uploads it). */
  onFinished?: (clientId: string) => void;
};

export type RecordingScreenState = {
  view: RunView;
  /** An action is running: the buttons ignore presses. */
  busy: boolean;
  /** The local store could not be read; nothing can start. Its text is still to be approved. */
  storeUnavailable: boolean;
  isConfirmingFinish: boolean;
  /** Android 13+ without the permission: the recording notification would not show (D-88). */
  isNotificationPermissionMissing: boolean;
  start: () => void;
  pause: () => void;
  resume: () => void;
  requestFinish: () => void;
  cancelFinish: () => void;
  confirmFinish: () => void;
};

/** How often the open screen reads the run back: the location task writes it in the meantime. */
export const RECORDING_REFRESH_MS = 1000;

/**
 * P-08 state and actions (CTZ-33). The screen holds no tracker logic: it reads the stored run,
 * the location permission and the clock, derives the view (`deriveRunView`) and sends actions
 * (`recordingActions.ts`). On opening it recovers a run the OS killed (`recoverRun`).
 */
export function useRecordingScreen({
  userId,
  autoPause,
  dependencies,
  onFinished,
}: UseRecordingScreenOptions): RecordingScreenState {
  const [permission, setPermission] = useState<LocationPermissionSnapshot>(
    CHECKING_PERMISSION_SNAPSHOT,
  );
  const [recording, setRecording] = useState<StoredRecording | null>(null);
  const [storeUnavailable, setStoreUnavailable] = useState(false);
  const [now, setNow] = useState(() => dependencies.now());
  const [busy, setBusy] = useState(false);
  const [notifications, setNotifications] = useState<NotificationPermissionLevel>('not_required');
  const [isConfirmingFinish, setIsConfirmingFinish] = useState(false);

  const reload = useCallback(() => {
    try {
      setRecording(userId ? dependencies.store.findUnfinished(userId) : null);
      setStoreUnavailable(false);
    } catch {
      setRecording(null);
      setStoreUnavailable(true);
    }
    setNow(dependencies.now());
  }, [dependencies, userId]);

  const reloadPermission = useCallback(async () => {
    setPermission(await dependencies.readPermission());
    setNotifications(await dependencies.readNotificationPermission());
  }, [dependencies]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (userId) {
        try {
          await recoverRun(dependencies, userId);
        } catch {
          // `reload` reports the store as unavailable.
        }
      }
      if (cancelled) {
        return;
      }
      reload();
      const snapshot = await dependencies.readPermission();
      if (cancelled) {
        return;
      }
      setPermission(snapshot);
      const level = await dependencies.readNotificationPermission();
      if (!cancelled) {
        setNotifications(level);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dependencies, userId, reload]);

  // A cold start can open P-08 before the app is active, when `recoverRun` cannot start the
  // foreground service: it starts on the first change to active, once.
  useEffect(() => {
    if (!userId || dependencies.isAppActive()) {
      return undefined;
    }
    let subscription: { remove: () => void } | null = null;
    const stop = () => {
      subscription?.remove();
      subscription = null;
    };
    subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !subscription) {
        return;
      }
      stop();
      restartForegroundService(dependencies, userId).catch(() => {
        // Resume tries again.
      });
    });
    return stop;
  }, [dependencies, userId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        reload();
        void reloadPermission();
      }
    });
    return () => subscription.remove();
  }, [reload, reloadPermission]);

  const hasRun = recording !== null;
  useEffect(() => {
    if (!hasRun) {
      return undefined;
    }
    const timer = setInterval(reload, RECORDING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [hasRun, reload]);

  const view = deriveRunView(recording, permission, now);
  const clientId = view.clientId;

  const runAction = useCallback(
    (action: () => Promise<unknown> | unknown) => {
      if (busy) {
        return;
      }
      setBusy(true);
      void (async () => {
        try {
          await action();
        } catch {
          // A store error shows up in the next read (`storeUnavailable`).
        } finally {
          setBusy(false);
          reload();
        }
      })();
    },
    [busy, reload],
  );

  const start = useCallback(() => {
    runAction(async () => {
      const result = await startRun(dependencies, userId, autoPause);
      if (result.kind === 'location_failed') {
        await reloadPermission();
      }
    });
  }, [autoPause, dependencies, reloadPermission, runAction, userId]);

  const pause = useCallback(() => {
    if (clientId) {
      runAction(() => pauseRun(dependencies, clientId));
    }
  }, [clientId, dependencies, runAction]);

  const resume = useCallback(() => {
    if (clientId) {
      runAction(async () => {
        const result = await resumeRun(dependencies, clientId);
        if (result.kind === 'location_failed') {
          await reloadPermission();
        }
      });
    }
  }, [clientId, dependencies, reloadPermission, runAction]);

  const requestFinish = useCallback(() => setIsConfirmingFinish(true), []);
  const cancelFinish = useCallback(() => setIsConfirmingFinish(false), []);
  const confirmFinish = useCallback(() => {
    if (clientId) {
      runAction(async () => {
        const result = await finishRun(dependencies, clientId);
        setIsConfirmingFinish(false);
        if (result.kind === 'saved') {
          onFinished?.(clientId);
        }
      });
    }
  }, [clientId, dependencies, onFinished, runAction]);

  return {
    view,
    busy,
    storeUnavailable,
    isConfirmingFinish,
    isNotificationPermissionMissing:
      notifications !== 'granted' && notifications !== 'not_required',
    start,
    pause,
    resume,
    requestFinish,
    cancelFinish,
    confirmFinish,
  };
}
