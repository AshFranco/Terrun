import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ApiError,
  getUserErrorMessage,
  isValidActivityId,
  useActivityQuery,
  useDeleteActivityMutation,
  useUpdateActivityMutation,
  type ActivityType,
  type ActivityVisibility,
} from '@/api';
import {
  ACTIVITY_DESCRIPTION_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
  activityToEditValues,
  buildActivityPatch,
  ChoiceChips,
  validateActivityEdit,
  type ActivityEditErrors,
  type ActivityEditValues,
  type ChoiceOption,
} from '@/activities';
import { AuthBanner } from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

const ACTIVITY_TYPES: readonly ActivityType[] = ['run', 'jog', 'walk'];

export default function EditActivityScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams<{ id?: string }>();
  const activityId = typeof params.id === 'string' ? params.id : undefined;
  const hasValidId = isValidActivityId(activityId);

  const activityQuery = useActivityQuery(activityId);
  const updateActivity = useUpdateActivityMutation(activityId ?? '');
  const deleteActivity = useDeleteActivityMutation(activityId ?? '');
  const activity = activityQuery.data;

  const [values, setValues] = useState<ActivityEditValues | null>(null);
  const [errors, setErrors] = useState<ActivityEditErrors>({});
  const [banner, setBanner] = useState<{ message: string; tone: 'error' | 'info' } | null>(null);

  useEffect(() => {
    if (activity && values === null) {
      setValues(activityToEditValues(activity));
    }
  }, [activity, values]);

  const typeOptions = useMemo<readonly ChoiceOption<ActivityType>[]>(
    () => ACTIVITY_TYPES.map((type) => ({ value: type, label: t(`activities.types.${type}`) })),
    [],
  );

  // `followers` has no feature behind it yet (D-46): it is only listed when the activity already has it
  const visibilityOptions = useMemo<readonly ChoiceOption<ActivityVisibility>[]>(() => {
    const options: ActivityVisibility[] = ['public', 'private'];
    if (activity?.visibility === 'followers') {
      options.splice(1, 0, 'followers');
    }
    return options.map((visibility) => ({
      value: visibility,
      label: t(`activities.visibility.${visibility}`),
    }));
  }, [activity?.visibility]);

  const setField = <K extends keyof ActivityEditValues>(key: K, value: ActivityEditValues[K]) => {
    setValues((previous) => (previous ? { ...previous, [key]: value } : previous));
    if (key === 'title' || key === 'description') {
      setErrors((previous) => ({ ...previous, [key]: undefined }));
    }
  };

  const handleSave = async () => {
    if (!activity || !values || !activityId) {
      return;
    }

    setBanner(null);
    const validation = validateActivityEdit(values);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const patch = buildActivityPatch(activity, values);
    if (Object.keys(patch).length === 0) {
      setBanner({ message: t('activities.edit.noChangesBanner'), tone: 'info' });
      return;
    }

    try {
      await updateActivity.mutateAsync(patch);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace(`/activity/${activityId}`);
      }
    } catch (error) {
      setBanner({ message: getUserErrorMessage(error), tone: 'error' });
    }
  };

  const handleDelete = async () => {
    setBanner(null);
    try {
      await deleteActivity.mutateAsync();
      router.replace('/profile/activities');
    } catch (error) {
      setBanner({ message: getUserErrorMessage(error), tone: 'error' });
    }
  };

  const handleDeletePress = () => {
    Alert.alert(
      t('activities.edit.deleteConfirmTitle'),
      t('activities.edit.deleteConfirmMessage'),
      [
        { text: t('activities.edit.deleteCancelAction'), style: 'cancel' },
        {
          text: t('activities.edit.deleteConfirmAction'),
          style: 'destructive',
          onPress: () => void handleDelete(),
        },
      ],
      { cancelable: true },
    );
  };

  const cancelButton = (
    <Button
      label={t('activities.edit.cancelButton')}
      variant="ghost"
      onPress={() => {
        if (router.canGoBack()) {
          router.back();
        } else if (activityId && hasValidId) {
          router.replace(`/activity/${activityId}`);
        } else {
          router.replace('/profile/activities');
        }
      }}
      fullWidth
      testID="activity-edit-cancel-button"
    />
  );

  const isNotFound =
    !hasValidId ||
    (activityQuery.error instanceof ApiError &&
      (activityQuery.error.status === 404 || activityQuery.error.status === 403));

  if (isNotFound) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-edit-not-found">
          <AuthBanner message={t('activities.edit.notFound')} tone="error" />
          {cancelButton}
        </Card>
      </SafeAreaView>
    );
  }

  if (activityQuery.isPending) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator
          size="large"
          color={colors.brand.primary}
          testID="activity-edit-loading"
        />
        <Text style={styles.secondaryText}>{t('activities.edit.loading')}</Text>
      </SafeAreaView>
    );
  }

  if (activityQuery.isError || !activity) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-edit-load-error">
          <AuthBanner message={t('activities.edit.loadError')} tone="error" />
          <Button
            label={t('activities.edit.retry')}
            onPress={() => void activityQuery.refetch()}
            fullWidth
            testID="activity-edit-retry-button"
          />
          {cancelButton}
        </Card>
      </SafeAreaView>
    );
  }

  if (!activity.isOwner) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.messageCard} testID="activity-edit-not-owner">
          <AuthBanner message={t('activities.edit.notOwner')} tone="error" />
          {cancelButton}
        </Card>
      </SafeAreaView>
    );
  }

  if (!values) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator size="large" color={colors.brand.primary} />
      </SafeAreaView>
    );
  }

  const busy = updateActivity.isPending || deleteActivity.isPending;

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
            <Text style={styles.title}>{t('activities.edit.title')}</Text>
            <Text style={styles.secondaryText}>{t('activities.edit.subtitle')}</Text>

            {banner ? (
              <AuthBanner
                message={banner.message}
                tone={banner.tone}
                testID="activity-edit-banner"
              />
            ) : null}

            <TextField
              testID="activity-edit-title-input"
              label={t('activities.edit.titleLabel')}
              placeholder={t('activities.edit.titlePlaceholder')}
              value={values.title}
              onChangeText={(value) => setField('title', value)}
              maxLength={ACTIVITY_TITLE_MAX_LENGTH + 20}
              errorText={errors.title}
              editable={!busy}
            />
            <TextField
              testID="activity-edit-description-input"
              label={t('activities.edit.descriptionLabel')}
              placeholder={t('activities.edit.descriptionPlaceholder')}
              value={values.description}
              onChangeText={(value) => setField('description', value)}
              maxLength={ACTIVITY_DESCRIPTION_MAX_LENGTH + 50}
              multiline
              errorText={errors.description}
              editable={!busy}
            />
            <ChoiceChips
              label={t('activities.edit.typeLabel')}
              options={typeOptions}
              value={values.type}
              onChange={(value) => setField('type', value)}
              disabled={busy}
              testIDPrefix="activity-edit-type"
            />
            <ChoiceChips
              label={t('activities.edit.visibilityLabel')}
              options={visibilityOptions}
              value={values.visibility}
              onChange={(value) => setField('visibility', value)}
              disabled={busy}
              testIDPrefix="activity-edit-visibility"
            />

            <View style={styles.actions}>
              <Button
                label={t('activities.edit.saveButton')}
                onPress={() => void handleSave()}
                loading={updateActivity.isPending}
                disabled={deleteActivity.isPending}
                fullWidth
                testID="activity-edit-save-button"
              />
              {cancelButton}
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>{t('activities.edit.dangerTitle')}</Text>
            <Button
              label={t('activities.edit.deleteButton')}
              variant="secondary"
              onPress={handleDeletePress}
              loading={deleteActivity.isPending}
              disabled={updateActivity.isPending}
              fullWidth
              testID="activity-edit-delete-button"
            />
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
    keyboardView: {
      flex: 1,
    },
    centeredScreen: {
      flex: 1,
      backgroundColor: colors.background.primary,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.md,
    },
    messageCard: {
      width: '100%',
      padding: spacing.lg,
      gap: spacing.md,
    },
    scrollContent: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    actions: {
      gap: spacing.xs,
    },
  });
}
