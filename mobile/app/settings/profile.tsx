import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { useMeQuery, useUpdateProfileMutation } from '@/api';
import { AuthBanner, DISPLAY_NAME_MAX_LENGTH } from '@/auth';
import {
  BottomSheet,
  Button,
  EmptyState,
  IconButton,
  ListGroup,
  ListRow,
  PageScreen,
  SectionTitle,
  SevenCells,
  Skeleton,
  StatGrid,
  StatTile,
  SwitchRow,
  TextField,
} from '@/components';
import { t } from '@/i18n';
import {
  BIO_MAX_LENGTH,
  birthDateOrDefault,
  BirthDateWheels,
  buildUpdateProfilePatch,
  CITY_MAX_LENGTH,
  COMPLETION_TOTAL,
  countryName,
  CountrySheet,
  EditablePhoto,
  getProfileCompletion,
  mapProfileApiError,
  profileToFormValues,
  useProfilePhoto,
  validateProfileForm,
  type MeProfile,
  type ProfileFieldErrors,
  type ProfileFieldName,
  type ProfileFormValues,
  type Sex,
} from '@/profile';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatCalendarDate } from '@/utils';

type SheetName =
  'identity' | 'bio' | 'city' | 'country' | 'birthDate' | 'sex' | 'weight' | 'height';

/** Fields that each sheet changes: the others keep the value of the server. */
const SHEET_FIELDS: Readonly<Record<SheetName, readonly ProfileFieldName[]>> = {
  identity: ['displayName', 'handle'],
  bio: ['bio'],
  city: ['city'],
  country: ['country'],
  birthDate: ['birthDate'],
  sex: ['sex'],
  weight: ['weightKg'],
  height: ['heightCm'],
};

const SEX_OPTIONS: readonly Sex[] = ['female', 'male', 'other', 'undisclosed'];
const AVATAR_SIZE = 104;
const COMPLETION_CELLS = 70;

/** P-17. Each datum opens a short sheet and is saved on its own. */
export default function EditProfileScreen(): React.JSX.Element {
  const router = useRouter();
  const meQuery = useMeQuery();
  const profile = meQuery.data?.profile;

  return (
    <PageScreen
      title={t('profileEdit.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
      backLabel={t('profileEdit.backButton')}
      backTestID="profile-back-button"
    >
      {profile ? (
        <ProfileEditor profile={profile} />
      ) : meQuery.isPending ? (
        <View
          style={loadingStyle}
          accessible
          accessibilityLabel={t('profileEdit.loading')}
          testID="profile-edit-loading"
        >
          <Skeleton height={94} borderRadius={radius.tile} />
          <Skeleton height={86} borderRadius={radius.tile} />
          <Skeleton height={148} borderRadius={radius.tile} />
        </View>
      ) : (
        <EmptyState icon="user" title={t('profileEdit.loadError')}>
          <Button
            label={t('profileEdit.retry')}
            onPress={() => void meQuery.refetch()}
            fullWidth
            testID="profile-edit-retry-button"
          />
        </EmptyState>
      )}
    </PageScreen>
  );
}

const loadingStyle = { gap: spacing.lg };

function ProfileEditor({ profile }: { profile: MeProfile }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const updateProfile = useUpdateProfileMutation();
  const photo = useProfilePhoto();

  const [openSheet, setOpenSheet] = useState<SheetName | null>(null);
  const [draft, setDraft] = useState<ProfileFormValues>(() => profileToFormValues(profile));
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  /** An error that is not of a field. It shows where the runner is: in the sheet or the screen. */
  const [error, setError] = useState<string | null>(null);

  const isSaving = updateProfile.isPending;
  const savingPrivacy = isSaving ? updateProfile.variables?.isPrivate : undefined;
  const completion = getProfileCompletion(profile);

  const open = (sheet: SheetName) => {
    setDraft(profileToFormValues(profile));
    setFieldErrors({});
    setError(null);
    setOpenSheet(sheet);
  };
  const close = () => {
    if (!isSaving) {
      setOpenSheet(null);
      setError(null);
    }
  };

  const setField = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  };

  const save = async (values: ProfileFormValues, fields: readonly ProfileFieldName[] = []) => {
    setError(null);
    const errors = validateProfileForm(values);
    const ownErrors = Object.fromEntries(
      fields.filter((field) => errors[field]).map((field) => [field, errors[field]]),
    ) as ProfileFieldErrors;
    setFieldErrors(ownErrors);
    if (Object.keys(ownErrors).length > 0) {
      return;
    }

    const patch = buildUpdateProfilePatch(profile, values);
    if (Object.keys(patch).length === 0) {
      setOpenSheet(null);
      return;
    }
    try {
      await updateProfile.mutateAsync(patch);
      setOpenSheet(null);
      AccessibilityInfo.announceForAccessibility(t('profileEdit.saved'));
    } catch (failure) {
      const mapped = mapProfileApiError(failure);
      setFieldErrors(mapped.fieldErrors);
      setError(mapped.bannerMessage);
    }
  };

  const saveSheet = (sheet: SheetName, values = draft) => void save(values, SHEET_FIELDS[sheet]);

  /** What every sheet has, with its save button. */
  const sheetProps = (sheet: SheetName, title: string) => ({
    isOpen: openSheet === sheet,
    title,
    onClose: close,
    testID: `profile-${sheet}-sheet`,
  });
  const sheetError = error ? (
    <AuthBanner message={error} tone="error" testID="profile-sheet-error" />
  ) : null;
  const saveButton = (sheet: SheetName, values?: ProfileFormValues) => (
    <Button
      label={t('profileEdit.save')}
      onPress={() => saveSheet(sheet, values)}
      loading={isSaving}
      disabled={SHEET_FIELDS[sheet].some((field) => fieldErrors[field])}
      fullWidth
      testID="profile-save-button"
    />
  );

  return (
    <>
      <View style={styles.identity}>
        <EditablePhoto
          photoUrl={profile.photoUrl}
          displayName={profile.displayName}
          size={AVATAR_SIZE}
          actions={photo}
        />
        <View style={styles.names}>
          <Text style={styles.name}>{profile.displayName}</Text>
          <Text style={styles.handle}>@{profile.handle}</Text>
        </View>
        <IconButton
          icon="pencil"
          label={t('profileEdit.editIdentity')}
          onPress={() => open('identity')}
          testID="profile-identity-button"
        />
      </View>

      {photo.error ? (
        <AuthBanner message={photo.error} tone="error" testID="profile-photo-error" />
      ) : null}
      {error && !openSheet ? (
        <AuthBanner message={error} tone="error" testID="profile-edit-error" />
      ) : null}

      <View style={styles.completion} testID="profile-completion">
        <SevenCells filled={completion.done} size={COMPLETION_CELLS} color={colors.progress} />
        <View style={styles.names}>
          <Text style={styles.completionTitle}>
            {t('profileEdit.completion.title', { done: completion.done, total: COMPLETION_TOTAL })}
          </Text>
          <Text style={styles.completionText}>{completion.summary}</Text>
        </View>
      </View>

      <SectionTitle>{t('profileEdit.sections.about')}</SectionTitle>
      <ListGroup>
        <ListRow
          icon="align-left"
          label={t('profileEdit.bioLabel')}
          value={profile.bio ?? t('profileEdit.add')}
          onPress={() => open('bio')}
          testID="profile-bio-row"
        />
        <ListRow
          icon="map-pin"
          label={t('profileEdit.cityLabel')}
          value={profile.city ?? t('profileEdit.add')}
          onPress={() => open('city')}
          testID="profile-city-row"
        />
        <ListRow
          icon="world"
          label={t('profileEdit.countryLabel')}
          value={countryName(profile.country) ?? t('profileEdit.add')}
          onPress={() => open('country')}
          testID="profile-country-row"
        />
      </ListGroup>

      <SectionTitle>{t('profileEdit.sections.body')}</SectionTitle>
      <StatGrid>
        <StatTile
          icon="calendar"
          label={t('profileEdit.birthDateShort')}
          value={profile.birthDate ? formatCalendarDate(profile.birthDate) : null}
          placeholder={t('profileEdit.add')}
          onPress={() => open('birthDate')}
          testID="profile-birth-date-tile"
        />
        <StatTile
          icon="gender-bigender"
          label={t('profileEdit.sexLabel')}
          value={profile.sex === 'undisclosed' ? null : t(`profileEdit.sexOptions.${profile.sex}`)}
          placeholder={t('profileEdit.sexOptions.undisclosed')}
          onPress={() => open('sex')}
          testID="profile-sex-tile"
        />
        <StatTile
          icon="weight"
          label={t('profileEdit.weightShort')}
          value={
            profile.weightKg === null
              ? null
              : t('profileEdit.weightValue', { value: profile.weightKg })
          }
          placeholder={t('profileEdit.add')}
          onPress={() => open('weight')}
          testID="profile-weight-tile"
        />
        <StatTile
          icon="ruler-2"
          label={t('profileEdit.heightShort')}
          value={
            profile.heightCm === null
              ? null
              : t('profileEdit.heightValue', { value: profile.heightCm })
          }
          placeholder={t('profileEdit.add')}
          onPress={() => open('height')}
          testID="profile-height-tile"
        />
      </StatGrid>

      <ListGroup>
        <SwitchRow
          icon="shield-lock"
          label={t('profileEdit.privacyLabel')}
          detail={t('profileEdit.privacyHint')}
          value={savingPrivacy ?? profile.isPrivate}
          onValueChange={(isPrivate) => void save({ ...profileToFormValues(profile), isPrivate })}
          disabled={isSaving}
          testID="profile-private-switch"
        />
      </ListGroup>

      <BottomSheet {...sheetProps('identity', t('profileEdit.identityTitle'))}>
        {sheetError}
        <TextField
          testID="profile-display-name-input"
          label={t('auth.register.displayNameLabel')}
          icon="user"
          value={draft.displayName}
          onChangeText={(value) => setField('displayName', value)}
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          autoCapitalize="words"
          errorText={fieldErrors.displayName}
          editable={!isSaving}
        />
        <TextField
          testID="profile-handle-input"
          label={t('auth.register.handleLabel')}
          helperText={t('auth.register.handleHelper')}
          icon="at"
          value={draft.handle}
          onChangeText={(value) => setField('handle', value)}
          autoCapitalize="none"
          autoCorrect={false}
          errorText={fieldErrors.handle}
          editable={!isSaving}
        />
        {saveButton('identity')}
      </BottomSheet>

      <BottomSheet {...sheetProps('bio', t('profileEdit.bioLabel'))}>
        {sheetError}
        <View>
          <TextField
            testID="profile-bio-input"
            label={t('profileEdit.bioLabel')}
            isLabelHidden
            placeholder={t('profileEdit.bioPlaceholder')}
            value={draft.bio}
            onChangeText={(value) => setField('bio', value)}
            maxLength={BIO_MAX_LENGTH}
            multiline
            autoFocus
            errorText={fieldErrors.bio}
            editable={!isSaving}
          />
          <Text style={styles.count} testID="profile-bio-count">
            {t('profileEdit.bioCount', { count: draft.bio.length, max: BIO_MAX_LENGTH })}
          </Text>
        </View>
        {saveButton('bio')}
      </BottomSheet>

      <BottomSheet {...sheetProps('city', t('profileEdit.cityLabel'))}>
        {sheetError}
        <TextField
          testID="profile-city-input"
          label={t('profileEdit.cityLabel')}
          isLabelHidden
          placeholder={t('profileEdit.cityPlaceholder')}
          icon="map-pin"
          value={draft.city}
          onChangeText={(value) => setField('city', value)}
          maxLength={CITY_MAX_LENGTH}
          autoFocus
          errorText={fieldErrors.city}
          editable={!isSaving}
        />
        {saveButton('city')}
      </BottomSheet>

      <CountrySheet
        isOpen={openSheet === 'country'}
        value={profile.country}
        errorMessage={fieldErrors.country ?? error}
        onSelect={(code) => saveSheet('country', { ...draft, country: code ?? '' })}
        onClose={close}
      />

      <BottomSheet {...sheetProps('birthDate', t('profileEdit.birthDateLabel'))}>
        {sheetError}
        <BirthDateWheels
          value={draft.birthDate}
          onChange={(value) => setField('birthDate', value)}
        />
        {fieldErrors.birthDate ? (
          <AuthBanner message={fieldErrors.birthDate} testID="profile-birth-date-error" />
        ) : (
          <Text style={styles.centeredNote}>{t('profileEdit.birthDateHelper')}</Text>
        )}
        {saveButton('birthDate', { ...draft, birthDate: birthDateOrDefault(draft.birthDate) })}
        {profile.birthDate ? (
          <Button
            label={t('profileEdit.birthDateRemove')}
            variant="ghost"
            tone="neutral"
            onPress={() => saveSheet('birthDate', { ...draft, birthDate: '' })}
            disabled={isSaving}
            fullWidth
            testID="profile-birth-date-remove"
          />
        ) : null}
      </BottomSheet>

      <BottomSheet {...sheetProps('sex', t('profileEdit.sexLabel'))}>
        {sheetError}
        <ListGroup variant="plain">
          {SEX_OPTIONS.map((option) => (
            <ListRow
              key={option}
              label={t(`profileEdit.sexOptions.${option}`)}
              selected={draft.sex === option}
              disabled={isSaving}
              onPress={() => {
                setField('sex', option);
                saveSheet('sex', { ...draft, sex: option });
              }}
              testID={`profile-sex-${option}`}
            />
          ))}
        </ListGroup>
      </BottomSheet>

      <BottomSheet {...sheetProps('weight', t('profileEdit.weightShort'))}>
        {sheetError}
        <TextField
          testID="profile-weight-input"
          label={t('profileEdit.weightLabel')}
          placeholder={t('profileEdit.weightPlaceholder')}
          helperText={t('profileEdit.weightHelper')}
          value={draft.weightKg}
          onChangeText={(value) => setField('weightKg', value)}
          keyboardType="decimal-pad"
          autoFocus
          errorText={fieldErrors.weightKg}
          editable={!isSaving}
        />
        {saveButton('weight')}
      </BottomSheet>

      <BottomSheet {...sheetProps('height', t('profileEdit.heightShort'))}>
        {sheetError}
        <TextField
          testID="profile-height-input"
          label={t('profileEdit.heightLabel')}
          placeholder={t('profileEdit.heightPlaceholder')}
          helperText={t('profileEdit.heightHelper')}
          value={draft.heightCm}
          onChangeText={(value) => setField('heightCm', value)}
          keyboardType="number-pad"
          maxLength={3}
          autoFocus
          errorText={fieldErrors.heightCm}
          editable={!isSaving}
        />
        {saveButton('height')}
      </BottomSheet>
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    names: { flex: 1 },
    name: { ...typography.scale.titleLg, color: colors.text.primary },
    handle: { ...typography.scale.body, color: colors.text.secondary },
    completion: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md + 2,
      minHeight: 86,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.tile,
      backgroundColor: colors.background.surface,
    },
    completionTitle: { ...typography.scale.titleSm, color: colors.text.primary },
    completionText: { ...typography.scale.bodySm, color: colors.text.secondary },
    count: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
      textAlign: 'right',
      marginTop: spacing.xs,
    },
    centeredNote: {
      ...typography.scale.bodySm,
      color: colors.text.secondary,
      textAlign: 'center',
    },
  });
}
