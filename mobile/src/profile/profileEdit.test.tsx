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
import { getProfileCompletion } from '@/profile/profileCompletion';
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
    canGoBack: () => true,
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

  it('saves each datum on its own with PATCH /api/v1/me/profile', async () => {
    const initial = makeMeFixture();
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(initial);
    const patchSpy = jest
      .spyOn(apiModule.apiClient, 'patch')
      .mockResolvedValueOnce(makeMeFixture({ city: 'La Vega' }))
      .mockResolvedValueOnce(makeMeFixture({ city: 'La Vega', isPrivate: true }))
      .mockResolvedValueOnce(makeMeFixture({ city: 'La Vega', isPrivate: true, sex: 'other' }));

    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-city-row'));
    fireEvent.changeText(screen.getByTestId('profile-city-input'), 'La Vega');
    fireEvent.press(screen.getByTestId('profile-save-button'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-city-row-value')).toHaveTextContent('La Vega');
    });
    expect(screen.queryByTestId('profile-city-input')).toBeNull();
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { city: 'La Vega' });

    fireEvent.press(screen.getByTestId('profile-private-switch'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-private-switch').props.accessibilityState).toMatchObject({
        checked: true,
        disabled: false,
      });
    });
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { isPrivate: true });

    fireEvent.press(screen.getByTestId('profile-sex-tile'));
    fireEvent.press(screen.getByTestId('profile-sex-other'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-sex-tile-value')).toHaveTextContent('Otro');
    });
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { sex: 'other' });
  });

  it('does not call the server without changes and drops what was typed when the sheet closes', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(makeMeFixture());
    const patchSpy = jest.spyOn(apiModule.apiClient, 'patch');
    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-bio-row'));
    expect(screen.getByTestId('profile-bio-count')).toHaveTextContent('20 / 300');
    fireEvent.changeText(screen.getByTestId('profile-bio-input'), 'Otra cosa');
    fireEvent.press(screen.getByTestId('profile-bio-sheet-close'));

    fireEvent.press(screen.getByTestId('profile-bio-row'));
    expect(screen.getByTestId('profile-bio-input').props.value).toBe('Corredor en Piantini');
    fireEvent.press(screen.getByTestId('profile-save-button'));
    expect(screen.queryByTestId('profile-bio-input')).toBeNull();
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it('chooses the country by its name, without accents, and can remove it', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(makeMeFixture());
    const patchSpy = jest
      .spyOn(apiModule.apiClient, 'patch')
      .mockResolvedValueOnce(makeMeFixture({ country: 'MX' }))
      .mockResolvedValueOnce(makeMeFixture({ country: null }));
    renderScreen();

    expect(await screen.findByText('República Dominicana')).toBeTruthy();
    fireEvent.press(screen.getByTestId('profile-country-row'));
    fireEvent.changeText(screen.getByTestId('profile-country-search'), 'mexi');
    expect(screen.queryByTestId('profile-country-DO')).toBeNull();
    fireEvent.press(screen.getByTestId('profile-country-MX'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-country-row-value')).toHaveTextContent('México');
    });
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { country: 'MX' });

    fireEvent.press(screen.getByTestId('profile-country-row'));
    fireEvent.changeText(screen.getByTestId('profile-country-search'), 'zzz');
    expect(screen.getByText(es.profileEdit.countryNotFound)).toBeTruthy();
    fireEvent.press(screen.getByTestId('profile-country-remove'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-country-row-value')).toHaveTextContent('Añadir');
    });
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { country: null });
  });

  it('sets the birth date with the wheels, never offers a day that is not real and can remove it', async () => {
    jest
      .spyOn(apiModule.apiClient, 'get')
      .mockResolvedValue(makeMeFixture({ birthDate: '2001-03-31' }));
    const patchSpy = jest
      .spyOn(apiModule.apiClient, 'patch')
      .mockResolvedValueOnce(makeMeFixture({ birthDate: '2001-04-30' }))
      .mockResolvedValueOnce(makeMeFixture({ birthDate: null }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-birth-date-tile'));
    // The month goes from March to April, which has 30 days.
    fireEvent.scroll(screen.getByTestId('birth-date-month-scroll'), {
      nativeEvent: { contentOffset: { x: 0, y: 118 } },
    });
    expect(screen.getByTestId('birth-date-day').props.accessibilityValue).toEqual({ text: '30' });
    fireEvent(screen.getByTestId('birth-date-day'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(screen.getByTestId('birth-date-day').props.accessibilityValue).toEqual({ text: '30' });

    fireEvent.press(screen.getByTestId('profile-save-button'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-birth-date-tile-value')).toHaveTextContent('30 abr 2001');
    });
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { birthDate: '2001-04-30' });

    fireEvent.press(screen.getByTestId('profile-birth-date-tile'));
    fireEvent.press(screen.getByTestId('profile-birth-date-remove'));
    await waitFor(() => {
      expect(screen.getByTestId('profile-birth-date-tile-value')).toHaveTextContent('Añadir');
    });
    expect(patchSpy).toHaveBeenLastCalledWith('/api/v1/me/profile', { birthDate: null });
  });

  it('explains the limit of the weight and blocks saving until it changes', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(makeMeFixture());
    const patchSpy = jest
      .spyOn(apiModule.apiClient, 'patch')
      .mockRejectedValue(new Error('SECRET_SERVER_DETAIL'));
    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-weight-tile'));
    fireEvent.changeText(screen.getByTestId('profile-weight-input'), '615');
    fireEvent.press(screen.getByTestId('profile-save-button'));
    expect(screen.getByText(es.profileEdit.validation.weightRange)).toBeTruthy();
    expect(screen.getByTestId('profile-save-button')).toBeDisabled();
    expect(patchSpy).not.toHaveBeenCalled();

    // A failure keeps the sheet open with what was typed.
    fireEvent.changeText(screen.getByTestId('profile-weight-input'), '61,5');
    fireEvent.press(screen.getByTestId('profile-save-button'));
    expect(await screen.findByTestId('profile-sheet-error')).toBeTruthy();
    expect(screen.queryByText(/SECRET_SERVER_DETAIL/)).toBeNull();
    expect(screen.getByTestId('profile-weight-input').props.value).toBe('61,5');
    expect(patchSpy).toHaveBeenCalledWith('/api/v1/me/profile', { weightKg: 61.5 });
  });

  it('counts the optional data of the profile and names the missing ones', async () => {
    jest
      .spyOn(apiModule.apiClient, 'get')
      .mockResolvedValue(makeMeFixture({ bio: null, heightCm: null }));
    renderScreen();

    expect(await screen.findByText('Perfil: 4 de 7')).toBeTruthy();
    expect(screen.getByText('Faltan foto, biografía y estatura')).toBeTruthy();

    const complete = makeMeFixture({ photoUrl: 'https://cdn.terrun.test/a.jpg' }).profile;
    expect(getProfileCompletion(complete)).toEqual({
      done: 7,
      summary: es.profileEdit.completion.full,
    });
    expect(getProfileCompletion({ ...complete, city: null }).summary).toBe('Falta ciudad');
  });

  it('maps 409 HANDLE_TAKEN to the handle field in Spanish', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(makeMeFixture());
    jest
      .spyOn(apiModule.apiClient, 'patch')
      .mockRejectedValue(new ApiError({ status: 409, code: 'HANDLE_TAKEN', traceId: 't-handle' }));

    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-identity-button'));
    fireEvent.changeText(screen.getByTestId('profile-handle-input'), 'ashley');
    fireEvent.press(screen.getByTestId('profile-save-button'));

    await waitFor(() => {
      expect(screen.getByText(es.errors.HANDLE_TAKEN)).toBeTruthy();
    });
  });

  it('uploads the resized photo, offers to remove it and deletes it', async () => {
    const withoutPhoto = makeMeFixture({ photoUrl: null });
    const withPhoto = makeMeFixture({
      photoUrl: 'https://cdn.terrun.test/avatars/u1/avatar.jpg',
    });
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(withoutPhoto);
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

    renderScreen();

    // Without a photo there is nothing to ask: it goes straight to the gallery.
    fireEvent.press(await screen.findByTestId('profile-photo-button'));
    expect(await screen.findByTestId('profile-edit-avatar-image')).toBeTruthy();
    expect(uploadSpy).toHaveBeenCalledWith('/api/v1/me/photo/upload-url', {
      contentType: 'image/jpeg',
      sizeBytes: 128,
    });
    expect(globalFetchSpy).toHaveBeenCalledTimes(1);
    expect(putSpy).toHaveBeenCalledWith('/api/v1/me/photo', { key: 'avatars/u1/avatar.jpg' });

    fireEvent.press(screen.getByTestId('profile-photo-button'));
    fireEvent.press(screen.getByTestId('profile-remove-photo-button'));
    expect(await screen.findByTestId('profile-edit-avatar-initials')).toBeTruthy();
    expect(deleteSpy).toHaveBeenCalledWith('/api/v1/me/photo');
  });

  it('says how to allow the photos when the permission is denied', async () => {
    jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(makeMeFixture());
    jest
      .spyOn(photoCompressorModule, 'pickAndPrepareProfilePhoto')
      .mockResolvedValue({ status: 'permission_denied' });
    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-photo-button'));
    expect(await screen.findByText(es.profileEdit.photoPermissionDenied)).toBeTruthy();
  });
});
