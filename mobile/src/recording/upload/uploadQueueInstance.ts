import { queryClient } from '@/api';
import { getRecordingStore, getUploadQueueStore } from '@/storage/recordingStoreInstance';

import { createActivityUploadQueue, type ActivityUploadQueue } from './uploadQueueRunner';
import { invalidateCachesAfterActivityUpload } from './useUploadQueueLifecycle';

let instance: ActivityUploadQueue | null = null;

/**
 * The upload queue of the app (CTZ-34), one per JS runtime so uploads stay serial (D-34). Null if
 * the local database cannot be opened: the runs in it are left untouched (D-86), P-08 reports it
 * and the next call tries again.
 */
export function getActivityUploadQueue(): ActivityUploadQueue | null {
  if (!instance) {
    try {
      instance = createActivityUploadQueue({
        uploadStore: getUploadQueueStore(),
        recordingStore: getRecordingStore(),
        onUploaded: () => {
          void invalidateCachesAfterActivityUpload(queryClient);
        },
      });
    } catch {
      return null;
    }
  }
  return instance;
}
