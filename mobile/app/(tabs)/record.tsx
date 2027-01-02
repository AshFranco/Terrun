import { useNavigation, useRouter } from 'expo-router';
import React, { useCallback, useLayoutEffect } from 'react';
import { AppState } from 'react-native';

import { useMeQuery } from '@/api';
import { t } from '@/i18n';
import { readLocationPermissionsSnapshot } from '@/onboarding/locationPermissions';
import { readNotificationPermission } from '@/onboarding/notificationPermission';
import { RecordScreen } from '@/recording/RecordScreen';
import { recordingLocationService } from '@/recording/recordingLocation';
import { RECOVERY_MAX_GAP_S } from '@/recording/recoveryFallback';
import { APP_RUNTIME } from '@/recording/runtimeOrigin';
import { useAutoPauseSettings } from '@/recording/useAutoPauseSettings';
import {
  DEFAULT_ACTIVITY_TYPE,
  getActivityUploadQueue,
  PendingUploadsCard,
  usePendingUploads,
} from '@/recording/upload';
import type { RecordScreenDependencies } from '@/recording/useRecordingScreen';
import { useSessionStore } from '@/state';
import { getRecordingStore } from '@/storage/recordingStoreInstance';
import { newClientId } from '@/utils/clientId';

/** The real store opens on first use, the first time P-08 reads it. */
const appDependencies: RecordScreenDependencies = {
  get store() {
    return getRecordingStore();
  },
  location: recordingLocationService,
  newClientId,
  now: Date.now,
  isAppActive: () => AppState.currentState === 'active',
  runtime: APP_RUNTIME,
  recoveryMaxGapS: RECOVERY_MAX_GAP_S,
  readPermission: readLocationPermissionsSnapshot,
  readNotificationPermission,
};

/**
 * P-08 Grabar (CTZ-33). The screen title comes from here so the tab label stays in the tabs
 * layout. Auto-pause is on by default (LLD §5.1) until `/me` brings the runner's preference.
 */
export default function RecordRoute(): React.JSX.Element {
  const navigation = useNavigation();
  const router = useRouter();
  const userId = useSessionStore((state) => state.user?.id ?? null);
  const me = useMeQuery();
  const autoPause = useAutoPauseSettings(me.data?.preferences.isAutoPauseEnabled ?? true);

  const queue = getActivityUploadQueue();
  const uploads = usePendingUploads(queue);

  useLayoutEffect(() => {
    navigation.setOptions({ headerTitle: t('run.title') });
  }, [navigation]);

  const openPermissions = useCallback(() => {
    router.push({ pathname: '/onboarding/permissions', params: { from: 'record' } });
  }, [router]);

  // The queue keeps the run on the phone before trying to upload it. With connection, the runner goes
  // to P-09; without it, or if the runner already left P-08 or started another run, the run
  // uploads on its own later.
  const uploadFinishedRun = useCallback(
    (clientId: string) => {
      if (!queue || !userId) {
        return;
      }
      queue
        .enqueueFinishedRecording({ clientId, userId, activityType: DEFAULT_ACTIVITY_TYPE })
        .then((result) => {
          if (
            result.outcome === 'uploaded' &&
            navigation.isFocused() &&
            !appDependencies.store.findUnfinished(userId)
          ) {
            router.push({
              pathname: '/activity/[id]/summary',
              params: { id: result.activityId },
            });
          }
        })
        .catch(() => {
          // The run is saved as finished: the next pass of the queue picks it up.
        });
    },
    [navigation, queue, router, userId],
  );

  return (
    <RecordScreen
      userId={userId}
      autoPause={autoPause}
      dependencies={appDependencies}
      onOpenPermissions={openPermissions}
      onFinished={uploadFinishedRun}
      idleNotice={
        <PendingUploadsCard
          entries={uploads.entries}
          onRetryNow={uploads.retryNow}
          onDiscardFailed={uploads.discardFailed}
        />
      }
    />
  );
}
