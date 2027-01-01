import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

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
import {
  Button,
  ConfirmSheet,
  EmptyState,
  ListGroup,
  ListRow,
  PageScreen,
  Skeleton,
  TextField,
} from '@/components';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const ACTIVITY_TYPES: readonly ActivityType[] = ['run', 'jog', 'walk'];

/** P-12. */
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
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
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
      setIsConfirmingDelete(false);
      setBanner({ message: getUserErrorMessage(error), tone: 'error' });
    }
  };

  const screen = {
    title: t('activities.edit.title'),
    onBack: () => {
      if (router.canGoBack()) {
        router.back();
      } else if (activityId && hasValidId) {
        router.replace(`/activity/${activityId}`);
      } else {
        router.replace('/profile/activities');
      }
    },
    backTestID: 'activity-edit-cancel-button',
  };

  const isNotFound =
    !hasValidId ||
    (activityQuery.error instanceof ApiError &&
      (activityQuery.error.status === 404 || activityQuery.error.status === 403));

  if (isNotFound) {
    return (
      <PageScreen {...screen}>
        <EmptyState
          icon="search"
          title={t('activities.edit.notFound')}
          testID="activity-edit-not-found"
        />
      </PageScreen>
    );
  }

  if (activityQuery.isError) {
    return (
      <PageScreen {...screen}>
        <EmptyState
          icon="alert-circle"
          title={t('activities.edit.loadError')}
          testID="activity-edit-load-error"
        >
          <Button
            label={t('activities.edit.retry')}
            onPress={() => void activityQuery.refetch()}
            fullWidth
            testID="activity-edit-retry-button"
          />
        </EmptyState>
      </PageScreen>
    );
  }

  if (activity && !activity.isOwner) {
    return (
      <PageScreen {...screen}>
        <EmptyState
          icon="lock"
          title={t('activities.edit.notOwner')}
          testID="activity-edit-not-owner"
        />
      </PageScreen>
    );
  }

  if (!activity || !values) {
    return (
      <PageScreen {...screen}>
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('activities.edit.loading')}
          testID="activity-edit-loading"
        >
          <Skeleton height={52} borderRadius={radius.md} />
          <Skeleton height={84} borderRadius={radius.md} />
          <Skeleton width="70%" height={36} borderRadius={radius.full} />
        </View>
      </PageScreen>
    );
  }

  const busy = updateActivity.isPending || deleteActivity.isPending;

  return (
    <PageScreen
      {...screen}
      backDisabled={busy}
      footer={
        <View style={styles.footer}>
          <ListGroup>
            <ListRow
              icon="trash"
              tone="danger"
              label={t('activities.edit.deleteButton')}
              trailing={null}
              onPress={() => setIsConfirmingDelete(true)}
              disabled={busy}
              testID="activity-edit-delete-button"
            />
          </ListGroup>
          <Button
            label={t('activities.edit.saveButton')}
            onPress={() => void handleSave()}
            loading={updateActivity.isPending}
            disabled={deleteActivity.isPending}
            fullWidth
            testID="activity-edit-save-button"
          />
        </View>
      }
    >
      <View style={styles.form}>
        {banner ? (
          <AuthBanner message={banner.message} tone={banner.tone} testID="activity-edit-banner" />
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
        <Text style={styles.note}>{t('activities.edit.officialNote')}</Text>
      </View>

      <ConfirmSheet
        isOpen={isConfirmingDelete}
        title={t('activities.edit.deleteConfirmTitle')}
        message={t('activities.edit.deleteConfirmMessage')}
        confirmLabel={t('activities.edit.deleteConfirmAction')}
        cancelLabel={t('activities.edit.deleteCancelAction')}
        onConfirm={() => void handleDelete()}
        onCancel={() => setIsConfirmingDelete(false)}
        isDestructive
        loading={deleteActivity.isPending}
        testID="activity-delete"
      />
    </PageScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    loading: { gap: spacing.lg },
    form: { gap: spacing.lg },
    footer: { gap: spacing.md + 2 },
    note: { ...typography.scale.bodySm, color: colors.text.secondary },
  });
}
