import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useMeQuery, useUpdateProfileMutation } from '@/api';
import { AuthBanner } from '@/auth';
import {
  Button,
  hexBadgeHeight,
  HeroScreen,
  SelectField,
  TextField,
  type HeroDrawing,
} from '@/components';
import { t } from '@/i18n';
import { hasCompletedPermissionsOnboarding } from '@/onboarding';
import {
  BIO_MAX_LENGTH,
  buildUpdateProfilePatch,
  CITY_MAX_LENGTH,
  countryName,
  CountrySheet,
  EditablePhoto,
  mapProfileApiError,
  profileToFormValues,
  useProfilePhoto,
  validateProfileForm,
  type ProfileFieldErrors,
} from '@/profile';
import { useSessionStore } from '@/state';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

const DRAWING: HeroDrawing = {
  height: 270,
  mapOffset: 130,
  origin: [195, 110],
  cells: [
    [-2, 1, 'done'],
    [2, -2, 'joined'],
    [3, -2, 'joined'],
    [-1, 1, 'done'],
    [-2, 2, 'done'],
  ],
};
const AVATAR_SIZE = 124;

/**
 * Optional step after the first verification of the email: what other runners see of the profile.
 * Nothing here blocks the way to the map, not even an error when saving.
 */
export default function CompleteProfileScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const sessionUser = useSessionStore((state) => state.user);
  const profile = useMeQuery().data?.profile;
  const updateProfile = useUpdateProfileMutation();
  const photo = useProfilePhoto();

  const [city, setCity] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null | undefined>(undefined);
  const [bio, setBio] = useState<string | null>(null);
  const [isCountryOpen, setIsCountryOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [error, setError] = useState<string | null>(null);

  // Until the runner touches a field it shows what the server has.
  const shownCity = city ?? profile?.city ?? '';
  const shownCountry = country === undefined ? (profile?.country ?? null) : country;
  const shownBio = bio ?? profile?.bio ?? '';
  const isBusy = updateProfile.isPending || photo.isBusy;

  const goOn = async () => {
    const seenPermissions = await hasCompletedPermissionsOnboarding();
    router.replace((seenPermissions ? '/(tabs)/map' : '/onboarding/permissions') as Href);
  };

  const handleSave = async () => {
    setError(null);
    if (!profile) {
      setError(t('profileEdit.loadError'));
      return;
    }
    const values = {
      ...profileToFormValues(profile),
      city: shownCity,
      country: shownCountry ?? '',
      bio: shownBio,
    };
    const { city: cityError, country: countryError, bio: bioError } = validateProfileForm(values);
    setFieldErrors({ city: cityError, country: countryError, bio: bioError });
    if (cityError || countryError || bioError) {
      return;
    }

    try {
      const patch = buildUpdateProfilePatch(profile, values);
      if (Object.keys(patch).length > 0) {
        await updateProfile.mutateAsync(patch);
      }
      await goOn();
    } catch (failure) {
      const mapped = mapProfileApiError(failure);
      setFieldErrors(mapped.fieldErrors);
      setError(mapped.bannerMessage);
    }
  };

  const banner = error ?? photo.error;
  return (
    <HeroScreen
      drawing={DRAWING}
      visibleHeight={150}
      attributionLift={hexBadgeHeight(AVATAR_SIZE) / 2}
      footer={
        <>
          <Button
            label={t('onboarding.profile.save')}
            onPress={() => void handleSave()}
            loading={updateProfile.isPending}
            disabled={photo.isBusy}
            fullWidth
            testID="complete-profile-save-button"
          />
          <Button
            label={t('onboarding.profile.skip')}
            variant="ghost"
            tone="neutral"
            onPress={() => void goOn()}
            disabled={isBusy}
            fullWidth
            testID="complete-profile-skip-button"
          />
        </>
      }
    >
      <View style={styles.avatar}>
        <EditablePhoto
          photoUrl={profile?.photoUrl ?? null}
          displayName={profile?.displayName ?? sessionUser?.displayName ?? ''}
          size={AVATAR_SIZE}
          actions={photo}
        />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {t('onboarding.profile.title')}
      </Text>
      <Text style={styles.subtitle}>{t('onboarding.profile.subtitle')}</Text>

      <View style={styles.form}>
        {banner ? (
          <AuthBanner message={banner} tone="error" testID="complete-profile-banner" />
        ) : null}
        <TextField
          testID="complete-profile-city-input"
          label={t('profileEdit.cityLabel')}
          placeholder={t('profileEdit.cityPlaceholder')}
          icon="map-pin"
          value={shownCity}
          onChangeText={setCity}
          maxLength={CITY_MAX_LENGTH}
          errorText={fieldErrors.city}
          editable={!isBusy}
        />
        <SelectField
          testID="complete-profile-country-field"
          label={t('profileEdit.countryLabel')}
          placeholder={t('profileEdit.countryPlaceholder')}
          icon="world"
          value={countryName(shownCountry)}
          onPress={() => setIsCountryOpen(true)}
          disabled={isBusy}
        />
        <TextField
          testID="complete-profile-bio-input"
          label={t('profileEdit.bioLabel')}
          placeholder={t('profileEdit.bioPlaceholder')}
          value={shownBio}
          onChangeText={setBio}
          maxLength={BIO_MAX_LENGTH}
          errorText={fieldErrors.bio}
          editable={!isBusy}
        />
      </View>

      <CountrySheet
        isOpen={isCountryOpen}
        value={shownCountry}
        onSelect={(code) => {
          setCountry(code);
          setIsCountryOpen(false);
        }}
        onClose={() => setIsCountryOpen(false)}
      />
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    // Half of the avatar goes over the map.
    avatar: {
      alignSelf: 'center',
      marginTop: -(spacing.xl + hexBadgeHeight(AVATAR_SIZE) / 2),
    },
    title: {
      ...typography.scale.titleXl,
      color: colors.text.primary,
      textAlign: 'center',
      marginTop: spacing.md,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
    form: { marginTop: spacing.xl, gap: spacing.lg },
  });
}
