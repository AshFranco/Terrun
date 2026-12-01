import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { ApiError, type PreparedProfilePhoto } from '@/api';

import {
  PROFILE_PHOTO_JPEG_QUALITY,
  PROFILE_PHOTO_MAX_BYTES,
  PROFILE_PHOTO_TARGET_PX,
} from './validation';

export type PickProfilePhotoOutcome =
  | { status: 'ready'; photo: PreparedProfilePhoto }
  | { status: 'canceled' }
  | { status: 'permission_denied' };

/**
 * Picks an image from the runner's gallery and resizes it to 512x512 JPEG (quality 0.75, ~100-200 KB)
 * so profile uploads stay well inside Cloudflare R2's free tier (`CTZ-105`, `CTZ-24`).
 */
export async function pickAndPrepareProfilePhoto(): Promise<PickProfilePhotoOutcome> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { status: 'permission_denied' };
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
  });

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return { status: 'canceled' };
  }

  const sourceUri = picked.assets[0]!.uri;
  const context = ImageManipulator.manipulate(sourceUri);
  context.resize({ width: PROFILE_PHOTO_TARGET_PX, height: PROFILE_PHOTO_TARGET_PX });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    compress: PROFILE_PHOTO_JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });

  rendered.release();
  context.release();

  const bytes = await new File(saved.uri).arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > PROFILE_PHOTO_MAX_BYTES) {
    throw new ApiError({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
  }

  return {
    status: 'ready',
    photo: {
      bytes,
      contentType: 'image/jpeg',
      uri: saved.uri,
    },
  };
}
