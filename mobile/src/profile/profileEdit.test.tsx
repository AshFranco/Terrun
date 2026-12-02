import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { File } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import * as apiModule from '@/api';
import { ApiError, createAppQueryClient, type MeResponse } from '@/api';
import { es } from '@/i18n';
import { AvatarBadge } from '@/profile/AvatarBadge';
import * as photoCompressorModule from '@/profile/photoCompressor';
import {
  buildUpdateProfilePatch,
  profileToFormValues,
  validateProfileForm,
} from '@/profile/validation';
import { sessionStore } from '@/state';

import EditProfileScreen from '../../app/settings/profile';

const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    back: mockBack,
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: jest.fn(),
  },
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn(),
}));

function makeMeFixture(overrides?: Partial<MeResponse['profile']>): MeResponse {
  return {
    user: {
      id: '01937c6a-4444-7000-8000-000000000004',
      email: 'corredor@terrun.test',
      isEmailVerified: true,
      role: 'runner',
      createdAt: '2026-11-20T12:00:00Z',
    },
    profile: {
      displayName: 'Rowlis Trinidad',
      handle: 'rowlis.run',
      photoUrl: null,
      bio: 'Corredor en Piantini',
      city: 'Santo Domingo',
      country: 'DO',
      birthDate: '2001-05-14',
      sex: 'male',
      weightKg: 70.5,
      heightCm: 175,
      isPrivate: false,
      updatedAt: '2026-11-30T12:00:00Z',
      ...overrides,
    },
    preferences: {
      units: 'metric',
      defaultVisibility: 'public',
      isAutoPauseEnabled: true,
      isVoiceCuesEnabled: false,
      voiceCueIntervalKm: 1,
      notifyZoneStolen: true,
      notifyKudos: true,
      notifyComments: true,
      notifyFollowers: true,
      notifyChallenges: true,
    },
    stats: {
      totalDistanceM: 15000,
      totalTimeS: 4500,
      totalActivities: 3,
      zonesConquered: 4,
      zonesOwned: 2,
      totalSteals: 1,
      totalXp: 520,
      level: 2,
      currentStreakWeeks: 2,
      longestStreakWeeks: 2,
      lastActivityAt: '2026-11-29T11:00:00Z',
    },
  };
}

function renderScreen() {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  return render(
    <QueryClientProvider client={qc}>
      <EditProfileScreen />
    </QueryClientProvider>,
  );
}

describe('CTZ-24 Profile validation & RFC 7396 diff', () => {
  const todayUtc = new Date('2026-11-30T00:00:00Z');

  it('enforces >= 18 adult birthDate, ISO-2 country, weight (25-300 kg) and height (100-250 cm)', () => {
    const base = profileToFormValues(makeMeFixture().profile);

    expect(validateProfileForm(base, todayUtc)).toEqual({});

    const invalid = validateProfileForm(
      {
        ...base,
        country: 'DOM',
        birthDate: '2011-11-30',
        weightKg: '15',
        heightCm: '280',
      },
      todayUtc,
    );

    expect(invalid.country).toBe(es.profileEdit.validation.countryInvalid);
    expect(invalid.birthDate).toBe(es.profileEdit.validation.birthDateUnderage);
    expect(invalid.weightKg).toBe(es.profileEdit.validation.weightRange);
    expect(invalid.heightCm).toBe(es.profileEdit.validation.heightRange);

    const impossibleCalendarDate = validateProfileForm(
      { ...base, birthDate: '2000-02-30' },
      todayUtc,
    );
    expect(impossibleCalendarDate.birthDate).toBe(es.profileEdit.validation.birthDateFormat);

    // Leap-year Feb 29 parity with C# DateOnly.AddYears(-18): cutoff on 2028-02-29 is 2010-02-28
    const leapToday = new Date('2028-02-29T00:00:00Z');
    expect(
      validateProfileForm({ ...base, birthDate: '2010-02-28' }, leapToday).birthDate,
    ).toBeUndefined();
    expect(validateProfileForm({ ...base, birthDate: '2010-03-01' }, leapToday).birthDate).toBe(
      es.profileEdit.validation.birthDateUnderage,
    );
    expect(validateProfileForm({ ...base, birthDate: '2010-02-29' }, leapToday).birthDate).toBe(
      es.profileEdit.validation.birthDateFormat,
    );
  });

  it('builds minimal RFC 7396 merge patch and sends explicit null for cleared optional fields', () => {
    const profile = makeMeFixture().profile;
    const unchanged = profileToFormValues(profile);
    expect(buildUpdateProfilePatch(profile, unchanged)).toEqual({});

    const edited = {
      ...unchanged,
      displayName: 'Rowlis T.',
      bio: '   ',
      weightKg: '',
      isPrivate: true,
    };

    expect(buildUpdateProfilePatch(profile, edited)).toEqual({
      displayName: 'Rowlis T.',
      bio: null,
      weightKg: null,
      isPrivate: true,
    });
  });

  it('resizes selected photo to 512x512 JPEG (0.75) and reads exact byte buffer', async () => {
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({
      granted: true,
    });
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///camera/raw-4000x3000.jpg' }],
    });

    const resizeMock = jest.fn();
    const releaseRenderedMock = jest.fn();
    const releaseContextMock = jest.fn();
    const saveAsyncMock = jest.fn().mockResolvedValue({
      uri: 'file:///cache/resized-512x512.jpg',
      width: 512,
      height: 512,
    });

    (ImageManipulator.manipulate as jest.Mock).mockReturnValue({
      resize: resizeMock,
      renderAsync: jest.fn().mockResolvedValue({
        saveAsync: saveAsyncMock,
        release: releaseRenderedMock,
      }),
      release: releaseContextMock,
    });

    (File as unknown as jest.Mock).mockImplementation(() => ({
      arrayBuffer: async () => new Uint8Array(180).buffer,
    }));

    const outcome = await photoCompressorModule.pickAndPrepareProfilePhoto();

    expect(resizeMock).toHaveBeenCalledWith({ width: 512, height: 512 });
    expect(saveAsyncMock).toHaveBeenCalledWith({ compress: 0.75, format: 'jpeg' });
    expect(releaseRenderedMock).toHaveBeenCalledTimes(1);
    expect(releaseContextMock).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({
      status: 'ready',
      photo: {
        bytes: expect.any(ArrayBuffer),
        contentType: 'image/jpeg',
        uri: 'file:///cache/resized-512x512.jpg',
      },
    });
    if (outcome.status === 'ready') {
      expect(outcome.photo.bytes.byteLength).toBe(180);
    }
  });

  it('releases native ImageManipulator handles even if decoding or saving fails', async () => {
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({
      granted: true,
    });
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///camera/corrupted.jpg' }],
    });

    const releaseRenderedMock = jest.fn();
    const releaseContextMock = jest.fn();
    (ImageManipulator.manipulate as jest.Mock).mockReturnValue({
      resize: jest.fn(),
      renderAsync: jest.fn().mockResolvedValue({
        saveAsync: jest.fn().mockRejectedValue(new Error('Corrupt JPEG stream')),
        release: releaseRenderedMock,
      }),
      release: releaseContextMock,
    });

    await expect(photoCompressorModule.pickAndPrepareProfilePhoto()).rejects.toThrow(
      'Corrupt JPEG stream',
    );
    expect(releaseRenderedMock).toHaveBeenCalledTimes(1);
    expect(releaseContextMock).toHaveBeenCalledTimes(1);
  });

  it('AvatarBadge only renders https:// image URIs and blocks http/file/javascript schemes', () => {
    const httpsView = render(
      <AvatarBadge
        photoUrl="https://cdn.terrun.test/avatars/u1/safe.jpg"
        displayName="Rowlis Trinidad"
        testID="avatar-https"
      />,
    );
    expect(screen.getByTestId('avatar-https-image')).toBeTruthy();
    httpsView.unmount();

    for (const unsafeUrl of [
      'http://cdn.terrun.test/avatars/u1/cleartext.jpg',
      'file:///data/user/0/com.terrun.app/secret.db',
      'javascript:alert(1)',
    ]) {
      const unsafeView = render(
        <AvatarBadge photoUrl={unsafeUrl} displayName="Rowlis Trinidad" testID="avatar-unsafe" />,
      );
      expect(screen.queryByTestId('avatar-unsafe-image')).toBeNull();
      expect(screen.getByTestId('avatar-unsafe-initials')).toBeTruthy();
      unsafeView.unmount();
    }
  });
});

describe('CTZ-24 EditProfileScreen (P-17)', () => {
  beforeEach(async () => {
    mockReplace.mockClear();
    mockBack.mockClear();
    jest.restoreAllMocks();
    await sessionStore.getState().setSession({
      accessToken: 'access-p17',
      accessTokenExpiresAt: '2030-01-01T00:15:00Z',
      refreshToken: 'refresh-p17',
      refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
      user: {
        id: '01937c6a-4444-7000-8000-000000000004',
        email: 'corredor@terrun.test',
        displayName: 'Rowlis Trinidad',
        handle: 'rowlis.run',
        isEmailVerified: true,
        role: 'runner',
      },
    });
  });

  afterEach(async () => {
    await sessionStore.getState().clearSession('none');
  });

  it('loads GET /api/v1/me, submits PATCH /api/v1/me/profile, and shows saved banner', async () => {
    const initial = makeMeFixture();
    const updated = makeMeFixture({ city: 'La Vega', isPrivate: true });

    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(initial);
    const patchSpy = jest.spyOn(apiModule.apiClient, 'patch').mockResolvedValue(updated);

    const view = renderScreen();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Rowlis Trinidad')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('profile-city-input'), 'La Vega');
    fireEvent.press(screen.getByTestId('profile-private-checkbox'));
    fireEvent.press(screen.getByTestId('profile-save-button'));

    await waitFor(() => {
      expect(screen.getByText(es.profileEdit.savedBanner)).toBeTruthy();
    });

    expect(patchSpy).toHaveBeenCalledWith('/api/v1/me/profile', {
      city: 'La Vega',
      isPrivate: true,
    });

    view.unmount();
  });

  it('maps 409 HANDLE_TAKEN to the handle field in Spanish', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(makeMeFixture());
    jest
      .spyOn(apiModule.apiClient, 'patch')
      .mockRejectedValue(new ApiError({ status: 409, code: 'HANDLE_TAKEN', traceId: 't-handle' }));

    const view = renderScreen();

    await waitFor(() => {
      expect(screen.getByDisplayValue('rowlis.run')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('profile-handle-input'), 'ashley');
    fireEvent.press(screen.getByTestId('profile-save-button'));

    await waitFor(() => {
      expect(screen.getByText(es.errors.HANDLE_TAKEN)).toBeTruthy();
    });

    view.unmount();
  });

  it('uploads resized 512x512 photo and deletes existing photo', async () => {
    const withoutPhoto = makeMeFixture({ photoUrl: null });
    const withPhoto = makeMeFixture({
      photoUrl: 'https://cdn.terrun.test/avatars/u1/avatar.jpg',
    });

    jest
      .spyOn(apiModule.apiClient, 'get')
      .mockResolvedValueOnce(withoutPhoto)
      .mockResolvedValueOnce(withoutPhoto);

    jest.spyOn(photoCompressorModule, 'pickAndPrepareProfilePhoto').mockResolvedValue({
      status: 'ready',
      photo: {
        bytes: new Uint8Array(128).buffer,
        contentType: 'image/jpeg',
        uri: 'file:///cache/avatar-512.jpg',
      },
    });

    const uploadSpy = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue({
      uploadUrl: 'https://r2.cloudflarestorage.example/terrun-avatars/u1/avatar.jpg',
      method: 'PUT',
      headers: {},
      key: 'avatars/u1/avatar.jpg',
      expiresAt: '2026-11-30T12:05:00Z',
    });
    const globalFetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    const putSpy = jest.spyOn(apiModule.apiClient, 'put').mockResolvedValue(withPhoto);
    const deleteSpy = jest.spyOn(apiModule.apiClient, 'delete').mockResolvedValue(undefined);

    const view = renderScreen();

    await waitFor(() => {
      expect(screen.getByTestId('profile-change-photo-button')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('profile-change-photo-button'));

    await waitFor(() => {
      expect(screen.getByText(es.profileEdit.photoUpdated)).toBeTruthy();
    });
    expect(uploadSpy).toHaveBeenCalledWith('/api/v1/me/photo/upload-url', {
      contentType: 'image/jpeg',
      sizeBytes: 128,
    });
    expect(globalFetchSpy).toHaveBeenCalledTimes(1);
    expect(putSpy).toHaveBeenCalledWith('/api/v1/me/photo', { key: 'avatars/u1/avatar.jpg' });

    // Once photoUrl is set, remove button appears
    expect(screen.getByTestId('profile-remove-photo-button')).toBeTruthy();
    fireEvent.press(screen.getByTestId('profile-remove-photo-button'));

    await waitFor(() => {
      expect(screen.getByText(es.profileEdit.photoRemoved)).toBeTruthy();
    });
    expect(deleteSpy).toHaveBeenCalledWith('/api/v1/me/photo');

    view.unmount();
  });

  it('preserves unsaved form edits when changing or removing photo, then saves those edits', async () => {
    const initial = makeMeFixture({ bio: 'Bio original en el servidor', photoUrl: null });
    const afterPhotoUpload = makeMeFixture({
      bio: 'Bio original en el servidor',
      photoUrl: 'https://cdn.terrun.test/avatars/u1/new.jpg',
    });
    const afterSave = makeMeFixture({
      bio: 'Bio editada sin guardar todavía',
      photoUrl: 'https://cdn.terrun.test/avatars/u1/new.jpg',
    });

    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(initial);
    jest.spyOn(photoCompressorModule, 'pickAndPrepareProfilePhoto').mockResolvedValue({
      status: 'ready',
      photo: {
        bytes: new Uint8Array(128).buffer,
        contentType: 'image/jpeg',
        uri: 'file:///cache/avatar-512.jpg',
      },
    });
    jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue({
      uploadUrl: 'https://r2.cloudflarestorage.example/terrun-avatars/u1/new.jpg',
      method: 'PUT',
      headers: {},
      key: 'avatars/u1/new.jpg',
      expiresAt: '2026-12-02T12:05:00Z',
    });
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));
    jest.spyOn(apiModule.apiClient, 'put').mockResolvedValue(afterPhotoUpload);
    const patchSpy = jest.spyOn(apiModule.apiClient, 'patch').mockResolvedValue(afterSave);

    const view = renderScreen();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Bio original en el servidor')).toBeTruthy();
    });

    // Runner edits bio locally without saving yet, then uploads a new profile photo
    fireEvent.changeText(
      screen.getByTestId('profile-bio-input'),
      'Bio editada sin guardar todavía',
    );
    fireEvent.press(screen.getByTestId('profile-change-photo-button'));

    await waitFor(() => {
      expect(screen.getByText(es.profileEdit.photoUpdated)).toBeTruthy();
    });

    // Unsaved bio text must still be intact in the form and ready to PATCH
    expect(screen.getByDisplayValue('Bio editada sin guardar todavía')).toBeTruthy();

    fireEvent.press(screen.getByTestId('profile-save-button'));
    await waitFor(() => {
      expect(screen.getByText(es.profileEdit.savedBanner)).toBeTruthy();
    });
    expect(patchSpy).toHaveBeenCalledWith('/api/v1/me/profile', {
      bio: 'Bio editada sin guardar todavía',
    });

    view.unmount();
  });
});
