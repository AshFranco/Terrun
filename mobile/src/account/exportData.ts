import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { apiClient, DATA_EXPORT_PATH } from '@/api';
import { t } from '@/i18n';
import { sessionStore } from '@/state';

const FILE_NAME = 'terrun-mis-datos.zip';
const MIME_TYPE = 'application/zip';

/**
 * Downloads the ZIP with the data of the runner and opens the system share sheet. The file has the
 * full routes, so it never stays in the phone: it is erased when the sheet closes.
 */
export async function exportMyData(): Promise<void> {
  // The download does not go through the API client: this call renews an expired access token first
  await apiClient.get('/api/v1/me');
  const file = new File(Paths.cache, FILE_NAME);
  if (file.exists) {
    file.delete();
  }

  try {
    await File.downloadFileAsync(`${apiClient.baseUrl}${DATA_EXPORT_PATH}`, file, {
      headers: { Authorization: `Bearer ${sessionStore.getState().accessToken ?? ''}` },
    });
    await Sharing.shareAsync(file.uri, {
      mimeType: MIME_TYPE,
      dialogTitle: t('account.export.action'),
    });
  } finally {
    if (file.exists) {
      file.delete();
    }
  }
}
