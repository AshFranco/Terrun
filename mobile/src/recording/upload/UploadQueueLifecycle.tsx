import { useMemo } from 'react';

import { useSessionStore } from '@/state';

import { getActivityUploadQueue } from './uploadQueueInstance';
import { useUploadQueueLifecycle } from './useUploadQueueLifecycle';

/**
 * Keeps the upload queue running while a runner is signed in, whatever screen is open (CTZ-34,
 * RF-16). Mounted once in the root layout; it draws nothing. The database only opens with a session.
 */
export function UploadQueueLifecycle(): null {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  const queue = useMemo(
    () => (isAuthenticated ? getActivityUploadQueue() : null),
    [isAuthenticated],
  );
  useUploadQueueLifecycle(queue);
  return null;
}
