import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import {
  getUserErrorMessage,
  useMeQuery,
  useUpdatePreferencesMutation,
  type ActivityVisibility,
  type UpdatePreferencesRequest,
} from '@/api';
import { AuthBanner } from '@/auth';
import {
  Button,
  EmptyState,
  ListGroup,
  ListRow,
  PageScreen,
  SectionTitle,
  Skeleton,
  SwitchRow,
  type IconName,
} from '@/components';
import { t } from '@/i18n';
import { radius } from '@/theme';

// Product decision on #200 + D-95: only 'metric', defaultVisibility and auto-pause are exposed in P0/P1;
// voice cues and push notification toggles stay hidden while preserving their server values on PUT /me/preferences
const VISIBILITY_OPTIONS: readonly { value: ActivityVisibility; icon: IconName }[] = [
  { value: 'public', icon: 'world' },
  { value: 'followers', icon: 'users' },
  { value: 'private', icon: 'lock' },
];

function arePreferencesEqual(a: UpdatePreferencesRequest, b: UpdatePreferencesRequest): boolean {
  return (
    a.units === b.units &&
    a.defaultVisibility === b.defaultVisibility &&
    a.isAutoPauseEnabled === b.isAutoPauseEnabled &&
    a.isVoiceCuesEnabled === b.isVoiceCuesEnabled &&
    a.voiceCueIntervalKm === b.voiceCueIntervalKm &&
    a.notifyZoneStolen === b.notifyZoneStolen &&
    a.notifyKudos === b.notifyKudos &&
    a.notifyComments === b.notifyComments &&
    a.notifyFollowers === b.notifyFollowers &&
    a.notifyChallenges === b.notifyChallenges
  );
}

export default function PreferencesScreen(): React.JSX.Element {
  const router = useRouter();

  const meQuery = useMeQuery();
  const updateMutation = useUpdatePreferencesMutation();

  const [draft, setDraft] = useState<UpdatePreferencesRequest | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const serverPreferences = meQuery.data?.preferences;

  useEffect(() => {
    if (serverPreferences && draft === null) {
      setDraft({ ...serverPreferences });
    }
  }, [draft, serverPreferences]);

  const hasChanges = Boolean(
    draft && serverPreferences && !arePreferencesEqual(draft, serverPreferences),
  );

  const patchDraft = <K extends keyof UpdatePreferencesRequest>(
    key: K,
    value: UpdatePreferencesRequest[K],
  ) => {
    setSavedNotice(false);
    setSubmitError(null);
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  };

  const handleSave = async () => {
    if (!draft || !hasChanges) {
      return;
    }

    setSavedNotice(false);
    setSubmitError(null);
    try {
      const updated = await updateMutation.mutateAsync(draft);
      setDraft({ ...updated.preferences });
      setSavedNotice(true);
    } catch (error) {
      setSubmitError(getUserErrorMessage(error));
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));

  return (
    <PageScreen
      title={t('preferences.title')}
      onBack={goBack}
      backTestID="preferences-back-button"
      footer={
        draft ? (
          <Button
            label={t('preferences.saveAction')}
            onPress={() => void handleSave()}
            loading={updateMutation.isPending}
            disabled={!hasChanges || updateMutation.isPending}
            fullWidth
            testID="preferences-save-button"
          />
        ) : null
      }
    >
      {draft ? (
        <>
          {savedNotice ? (
            <AuthBanner
              message={t('preferences.savedBanner')}
              tone="success"
              testID="preferences-saved-banner"
            />
          ) : null}
          {submitError ? (
            <AuthBanner message={submitError} tone="error" testID="preferences-submit-error" />
          ) : null}

          <SectionTitle>{t('preferences.visibilityTitle')}</SectionTitle>
          <ListGroup>
            {VISIBILITY_OPTIONS.map(({ value, icon }) => (
              <ListRow
                key={value}
                icon={icon}
                label={t(`activities.visibility.${value}`)}
                selected={draft.defaultVisibility === value}
                onPress={() => patchDraft('defaultVisibility', value)}
                testID={`preferences-visibility-${value}`}
              />
            ))}
          </ListGroup>

          <SectionTitle>{t('preferences.trackingTitle')}</SectionTitle>
          <ListGroup>
            <SwitchRow
              icon="player-pause"
              label={t('preferences.autoPauseLabel')}
              detail={t('preferences.autoPauseHint')}
              value={draft.isAutoPauseEnabled}
              onValueChange={(next) => patchDraft('isAutoPauseEnabled', next)}
              testID="preferences-switch-auto-pause"
            />
            {/* Only the metric system for now (#200), so there is nothing to choose. */}
            <ListRow
              icon="ruler-2"
              label={t('preferences.unitsTitle')}
              value={t(`preferences.units.${draft.units}`)}
              testID={`preferences-unit-${draft.units}`}
            />
          </ListGroup>
        </>
      ) : meQuery.isError ? (
        <EmptyState
          icon="adjustments"
          title={getUserErrorMessage(meQuery.error)}
          testID="preferences-error"
        >
          <Button
            label={t('preferences.retry')}
            onPress={() => void meQuery.refetch()}
            fullWidth
            testID="preferences-retry-button"
          />
        </EmptyState>
      ) : (
        <View accessible accessibilityLabel={t('preferences.loading')} testID="preferences-loading">
          <Skeleton height={148} borderRadius={radius.tile} />
        </View>
      )}
    </PageScreen>
  );
}
