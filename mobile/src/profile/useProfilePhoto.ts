import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useDeleteProfilePhotoMutation, useUploadProfilePhotoMutation } from '@/api';
import { t } from '@/i18n';

import { pickAndPrepareProfilePhoto } from './photoCompressor';
import { mapProfileApiError } from './validation';

export type ProfilePhotoActions = {
  isBusy: boolean;
  /** Why the last change failed, already translated. */
  error: string | null;
  pick: () => Promise<void>;
  remove: () => Promise<void>;
};

/** Changes the photo of the runner right away; the new one reaches the screen with `GET /me`. */
export function useProfilePhoto(): ProfilePhotoActions {
  const upload = useUploadProfilePhotoMutation();
  const remove = useDeleteProfilePhotoMutation();
  const [error, setError] = useState<string | null>(null);

  const run = async (change: () => Promise<string | null>) => {
    setError(null);
    try {
      const done = await change();
      if (done) {
        AccessibilityInfo.announceForAccessibility(done);
      }
    } catch (failure) {
      setError(mapProfileApiError(failure).bannerMessage ?? t('errors.VALIDATION_ERROR'));
    }
  };

  return {
    isBusy: upload.isPending || remove.isPending,
    error,
    pick: () =>
      run(async () => {
        const outcome = await pickAndPrepareProfilePhoto();
        if (outcome.status === 'canceled') {
          return null;
        }
        if (outcome.status === 'permission_denied') {
          setError(t('profileEdit.photoPermissionDenied'));
          return null;
        }
        await upload.mutateAsync(outcome.photo);
        return t('profileEdit.photoUpdated');
      }),
    remove: () =>
      run(async () => {
        await remove.mutateAsync();
        return t('profileEdit.photoRemoved');
      }),
  };
}
