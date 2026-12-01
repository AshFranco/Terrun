import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  useDeleteProfilePhotoMutation,
  useMeQuery,
  useUpdateProfileMutation,
  useUploadProfilePhotoMutation,
} from '@/api';
import { AuthBanner, DISPLAY_NAME_MAX_LENGTH } from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import {
  AvatarBadge,
  BIO_MAX_LENGTH,
  buildUpdateProfilePatch,
  CITY_MAX_LENGTH,
  mapProfileApiError,
  pickAndPrepareProfilePhoto,
  profileToFormValues,
  validateProfileForm,
  type ProfileFieldErrors,
  type ProfileFormValues,
  type Sex,
} from '@/profile';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const SEX_OPTIONS: readonly Sex[] = ['female', 'male', 'other', 'undisclosed'];

export default function EditProfileScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const meQuery = useMeQuery();
  const updateProfile = useUpdateProfileMutation();
  const uploadPhoto = useUploadProfilePhotoMutation();
  const deletePhoto = useDeleteProfilePhotoMutation();

  const [values, setValues] = useState<ProfileFormValues | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'info' } | null>(null);

  useEffect(() => {
    if (meQuery.data && values === null) {
      setValues(profileToFormValues(meQuery.data.profile));
    }
  }, [meQuery.data, values]);

  const setField = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setValues((prev) => (prev ? { ...prev, [key]: value } : prev));
    if (key in fieldErrors) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handlePickPhoto = async () => {
    setBanner(null);
    try {
      const outcome = await pickAndPrepareProfilePhoto();
      if (outcome.status === 'canceled') {
        return;
      }
      if (outcome.status === 'permission_denied') {
        setBanner({ message: t('profileEdit.photoPermissionDenied'), tone: 'error' });
        return;
      }

      const updated = await uploadPhoto.mutateAsync(outcome.photo);
      setValues(profileToFormValues(updated.profile));
      setBanner({ message: t('profileEdit.photoUpdated'), tone: 'info' });
    } catch (error) {
      const mapped = mapProfileApiError(error);
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const handleRemovePhoto = async () => {
    setBanner(null);
    try {
      await deletePhoto.mutateAsync();
      setBanner({ message: t('profileEdit.photoRemoved'), tone: 'info' });
    } catch (error) {
      const mapped = mapProfileApiError(error);
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const handleSave = async () => {
    if (!meQuery.data || !values) {
      return;
    }

    setBanner(null);
    const errors = validateProfileForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const patch = buildUpdateProfilePatch(meQuery.data.profile, values);
    if (Object.keys(patch).length === 0) {
      setBanner({ message: t('profileEdit.noChangesBanner'), tone: 'info' });
      return;
    }

    try {
      const updated = await updateProfile.mutateAsync(patch);
      setValues(profileToFormValues(updated.profile));
      setBanner({ message: t('profileEdit.savedBanner'), tone: 'info' });
    } catch (error) {
      const mapped = mapProfileApiError(error);
      setFieldErrors(mapped.fieldErrors);
      if (mapped.bannerMessage) {
        setBanner({ message: mapped.bannerMessage, tone: 'error' });
      }
    }
  };

  const photoBusy = uploadPhoto.isPending || deletePhoto.isPending;
  const formBusy = updateProfile.isPending || photoBusy;

  if (meQuery.isPending) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator
          size="large"
          color={colors.brand.primary}
          testID="profile-edit-loading"
        />
        <Text style={styles.helperText}>{t('profileEdit.loading')}</Text>
      </SafeAreaView>
    );
  }

  if (meQuery.isError || !meQuery.data || !values) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.errorCard}>
          <AuthBanner message={t('profileEdit.loadError')} tone="error" />
          <Button
            label={t('profileEdit.retry')}
            onPress={() => void meQuery.refetch()}
            fullWidth
            testID="profile-edit-retry-button"
          />
          <Button
            label={t('profileEdit.backButton')}
            variant="ghost"
            onPress={() => router.back()}
            fullWidth
          />
        </Card>
      </SafeAreaView>
    );
  }

  const currentProfile = meQuery.data.profile;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            <Text style={styles.title}>{t('profileEdit.title')}</Text>
            <Text style={styles.subtitle}>{t('profileEdit.subtitle')}</Text>

            {banner ? (
              <AuthBanner
                message={banner.message}
                tone={banner.tone}
                testID="profile-edit-banner"
              />
            ) : null}

            <View style={styles.photoSection}>
              <Text style={styles.sectionHeading}>{t('profileEdit.photoSectionTitle')}</Text>
              <View style={styles.photoRow}>
                <AvatarBadge
                  photoUrl={currentProfile.photoUrl}
                  displayName={values.displayName || currentProfile.displayName}
                  size={76}
                  testID="profile-edit-avatar"
                />
                <View style={styles.photoButtons}>
                  <Button
                    label={t('profileEdit.changePhoto')}
                    variant="secondary"
                    onPress={() => void handlePickPhoto()}
                    loading={uploadPhoto.isPending}
                    disabled={deletePhoto.isPending || updateProfile.isPending}
                    testID="profile-change-photo-button"
                  />
                  {currentProfile.photoUrl ? (
                    <Button
                      label={t('profileEdit.removePhoto')}
                      variant="ghost"
                      onPress={() => void handleRemovePhoto()}
                      loading={deletePhoto.isPending}
                      disabled={uploadPhoto.isPending || updateProfile.isPending}
                      testID="profile-remove-photo-button"
                    />
                  ) : null}
                </View>
              </View>
              <Text style={styles.caption}>{t('profileEdit.photoHint')}</Text>
            </View>

            <TextField
              testID="profile-display-name-input"
              label={t('auth.register.displayNameLabel')}
              value={values.displayName}
              onChangeText={(v) => setField('displayName', v)}
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              errorText={fieldErrors.displayName}
              editable={!formBusy}
            />

            <TextField
              testID="profile-handle-input"
              label={t('auth.register.handleLabel')}
              helperText={t('auth.register.handleHelper')}
              value={values.handle}
              onChangeText={(v) => setField('handle', v)}
              autoCapitalize="none"
              autoCorrect={false}
              errorText={fieldErrors.handle}
              editable={!formBusy}
            />

            <TextField
              testID="profile-bio-input"
              label={t('profileEdit.bioLabel')}
              placeholder={t('profileEdit.bioPlaceholder')}
              value={values.bio}
              onChangeText={(v) => setField('bio', v)}
              maxLength={BIO_MAX_LENGTH}
              multiline
              errorText={fieldErrors.bio}
              editable={!formBusy}
            />

            <TextField
              testID="profile-city-input"
              label={t('profileEdit.cityLabel')}
              placeholder={t('profileEdit.cityPlaceholder')}
              value={values.city}
              onChangeText={(v) => setField('city', v)}
              maxLength={CITY_MAX_LENGTH}
              errorText={fieldErrors.city}
              editable={!formBusy}
            />

            <TextField
              testID="profile-country-input"
              label={t('profileEdit.countryLabel')}
              placeholder={t('profileEdit.countryPlaceholder')}
              helperText={t('profileEdit.countryHelper')}
              value={values.country}
              onChangeText={(v) => setField('country', v)}
              maxLength={2}
              autoCapitalize="characters"
              autoCorrect={false}
              errorText={fieldErrors.country}
              editable={!formBusy}
            />

            <TextField
              testID="profile-birth-date-input"
              label={t('profileEdit.birthDateLabel')}
              placeholder={t('profileEdit.birthDatePlaceholder')}
              helperText={t('profileEdit.birthDateHelper')}
              value={values.birthDate}
              onChangeText={(v) => setField('birthDate', v)}
              maxLength={10}
              autoCapitalize="none"
              autoCorrect={false}
              errorText={fieldErrors.birthDate}
              editable={!formBusy}
            />

            <View style={styles.fieldGroup}>
              <Text style={styles.groupLabel}>{t('profileEdit.sexLabel')}</Text>
              <View style={styles.sexGrid} accessibilityRole="radiogroup">
                {SEX_OPTIONS.map((option) => {
                  const selected = values.sex === option;
                  return (
                    <Pressable
                      key={option}
                      testID={`profile-sex-${option}`}
                      onPress={() => setField('sex', option)}
                      disabled={formBusy}
                      accessibilityRole="radio"
                      accessibilityLabel={t(`profileEdit.sexOptions.${option}`)}
                      accessibilityState={{ selected, disabled: formBusy }}
                      style={[styles.sexChip, selected && styles.sexChipSelected]}
                    >
                      <Text style={[styles.sexChipText, selected && styles.sexChipTextSelected]}>
                        {t(`profileEdit.sexOptions.${option}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <TextField
              testID="profile-weight-input"
              label={t('profileEdit.weightLabel')}
              placeholder={t('profileEdit.weightPlaceholder')}
              helperText={t('profileEdit.weightHelper')}
              value={values.weightKg}
              onChangeText={(v) => setField('weightKg', v)}
              keyboardType="decimal-pad"
              errorText={fieldErrors.weightKg}
              editable={!formBusy}
            />

            <TextField
              testID="profile-height-input"
              label={t('profileEdit.heightLabel')}
              placeholder={t('profileEdit.heightPlaceholder')}
              helperText={t('profileEdit.heightHelper')}
              value={values.heightCm}
              onChangeText={(v) => setField('heightCm', v)}
              keyboardType="number-pad"
              maxLength={3}
              errorText={fieldErrors.heightCm}
              editable={!formBusy}
            />

            <Pressable
              testID="profile-private-checkbox"
              onPress={() => setField('isPrivate', !values.isPrivate)}
              disabled={formBusy}
              accessibilityRole="checkbox"
              accessibilityLabel={t('profileEdit.privacyLabel')}
              accessibilityState={{ checked: values.isPrivate, disabled: formBusy }}
              style={styles.privacyRow}
            >
              <View style={[styles.checkboxBox, values.isPrivate && styles.checkboxBoxChecked]}>
                {values.isPrivate ? <Text style={styles.checkGlyph}>✓</Text> : null}
              </View>
              <Text style={styles.privacyText}>{t('profileEdit.privacyLabel')}</Text>
            </Pressable>

            <View style={styles.actions}>
              <Button
                label={t('profileEdit.saveButton')}
                onPress={() => void handleSave()}
                loading={updateProfile.isPending}
                disabled={photoBusy}
                fullWidth
                testID="profile-save-button"
              />
              <Button
                label={t('profileEdit.backButton')}
                variant="ghost"
                onPress={() => router.replace('/(tabs)/profile')}
                disabled={formBusy}
                fullWidth
                testID="profile-back-button"
              />
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    centeredScreen: {
      flex: 1,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.md,
    },
    errorCard: {
      width: '100%',
      gap: spacing.md,
    },
    keyboardView: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      padding: spacing.xl,
    },
    card: {
      padding: spacing.xl,
      gap: spacing.md,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    helperText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    photoSection: {
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    sectionHeading: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    photoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
    },
    photoButtons: {
      flex: 1,
      gap: spacing.xs,
    },
    caption: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    fieldGroup: {
      gap: spacing.xs,
    },
    groupLabel: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    sexGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    sexChip: {
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sexChipSelected: {
      borderWidth: 2,
      borderColor: colors.brand.primary,
      backgroundColor: colors.brand.primary,
    },
    sexChipText: {
      ...typography.scale.label,
      color: colors.text.primary,
    },
    sexChipTextSelected: {
      color: colors.brand.onPrimary,
      fontWeight: typography.weight.bold,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: layout.minTouchTargetSize,
      paddingVertical: spacing.xs,
    },
    checkboxBox: {
      width: 24,
      height: 24,
      borderRadius: radius.sm,
      borderWidth: 2,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxBoxChecked: {
      borderColor: colors.brand.primary,
      backgroundColor: colors.brand.primary,
    },
    checkGlyph: {
      ...typography.scale.label,
      color: colors.brand.onPrimary,
      fontWeight: typography.weight.bold,
    },
    privacyText: {
      ...typography.scale.body,
      color: colors.text.primary,
      flex: 1,
    },
    actions: {
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
  });
}
