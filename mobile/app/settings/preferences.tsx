import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getUserErrorMessage,
  useMeQuery,
  useUpdatePreferencesMutation,
  type ActivityVisibility,
  type UnitSystem,
  type UpdatePreferencesRequest,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const UNIT_OPTIONS: readonly UnitSystem[] = ['metric', 'imperial'];
const VISIBILITY_OPTIONS: readonly ActivityVisibility[] = ['public', 'followers', 'private'];
const VOICE_INTERVAL_OPTIONS: readonly number[] = [0.5, 1, 2, 5];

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

type PreferenceToggleRowProps = {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  testID: string;
  colors: ColorPalette;
  styles: ReturnType<typeof createStyles>;
};

function PreferenceToggleRow({
  label,
  hint,
  value,
  onValueChange,
  testID,
  colors,
  styles,
}: PreferenceToggleRowProps): React.JSX.Element {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {hint ? <Text style={styles.captionText}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border.strong, true: colors.brand.primary }}
        accessibilityLabel={label}
        testID={testID}
      />
    </View>
  );
}

export default function PreferencesScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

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

  const voiceIntervals = useMemo(() => {
    if (draft && !VOICE_INTERVAL_OPTIONS.includes(draft.voiceCueIntervalKm)) {
      return [...VOICE_INTERVAL_OPTIONS, draft.voiceCueIntervalKm].sort((a, b) => a - b);
    }
    return [...VOICE_INTERVAL_OPTIONS];
  }, [draft]);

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
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button
          label={t('preferences.backToProfile')}
          variant="ghost"
          onPress={goBack}
          testID="preferences-back-button"
        />

        <Text style={styles.title}>{t('preferences.title')}</Text>
        <Text style={styles.subtitle}>{t('preferences.subtitle')}</Text>

        {meQuery.isPending && !draft ? (
          <View style={styles.centeredBox} testID="preferences-loading">
            <ActivityIndicator size="large" color={colors.brand.primary} />
            <Text style={styles.subtitle}>{t('preferences.loading')}</Text>
          </View>
        ) : meQuery.isError && !draft ? (
          <Card style={styles.card} testID="preferences-error">
            <AuthBanner message={getUserErrorMessage(meQuery.error)} tone="error" />
            <Button
              label={t('preferences.retry')}
              onPress={() => void meQuery.refetch()}
              fullWidth
              testID="preferences-retry-button"
            />
          </Card>
        ) : draft ? (
          <>
            {savedNotice ? (
              <AuthBanner
                message={t('preferences.savedBanner')}
                tone="info"
                testID="preferences-saved-banner"
              />
            ) : null}

            {submitError ? (
              <AuthBanner message={submitError} tone="error" testID="preferences-submit-error" />
            ) : null}

            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>{t('preferences.unitsTitle')}</Text>
              <View style={styles.chipRow}>
                {UNIT_OPTIONS.map((unit) => {
                  const selected = draft.units === unit;
                  return (
                    <Pressable
                      key={unit}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => patchDraft('units', unit)}
                      style={[styles.chip, selected ? styles.chipActive : undefined]}
                      testID={`preferences-unit-${unit}`}
                    >
                      <Text style={[styles.chipText, selected ? styles.chipTextActive : undefined]}>
                        {t(`preferences.units.${unit}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.sectionTitle}>{t('preferences.visibilityTitle')}</Text>
              <View style={styles.chipRow}>
                {VISIBILITY_OPTIONS.map((visibility) => {
                  const selected = draft.defaultVisibility === visibility;
                  return (
                    <Pressable
                      key={visibility}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => patchDraft('defaultVisibility', visibility)}
                      style={[styles.chip, selected ? styles.chipActive : undefined]}
                      testID={`preferences-visibility-${visibility}`}
                    >
                      <Text style={[styles.chipText, selected ? styles.chipTextActive : undefined]}>
                        {t(`activities.visibility.${visibility}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>{t('preferences.trackingTitle')}</Text>
              <PreferenceToggleRow
                label={t('preferences.autoPauseLabel')}
                hint={t('preferences.autoPauseHint')}
                value={draft.isAutoPauseEnabled}
                onValueChange={(next) => patchDraft('isAutoPauseEnabled', next)}
                testID="preferences-switch-auto-pause"
                colors={colors}
                styles={styles}
              />
              <PreferenceToggleRow
                label={t('preferences.voiceCuesLabel')}
                hint={t('preferences.voiceCuesHint')}
                value={draft.isVoiceCuesEnabled}
                onValueChange={(next) => patchDraft('isVoiceCuesEnabled', next)}
                testID="preferences-switch-voice-cues"
                colors={colors}
                styles={styles}
              />

              {draft.isVoiceCuesEnabled ? (
                <View style={styles.intervalBlock} testID="preferences-voice-interval-block">
                  <Text style={styles.captionText}>{t('preferences.voiceIntervalLabel')}</Text>
                  <View style={styles.chipRow}>
                    {voiceIntervals.map((km) => {
                      const selected = draft.voiceCueIntervalKm === km;
                      return (
                        <Pressable
                          key={km}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => patchDraft('voiceCueIntervalKm', km)}
                          style={[styles.chip, selected ? styles.chipActive : undefined]}
                          testID={`preferences-voice-interval-${km}`}
                        >
                          <Text
                            style={[styles.chipText, selected ? styles.chipTextActive : undefined]}
                          >
                            {t('preferences.voiceIntervalOption', { km })}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </Card>

            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>{t('preferences.notificationsTitle')}</Text>
              <PreferenceToggleRow
                label={t('preferences.notifyZoneStolen')}
                value={draft.notifyZoneStolen}
                onValueChange={(next) => patchDraft('notifyZoneStolen', next)}
                testID="preferences-switch-notify-zone-stolen"
                colors={colors}
                styles={styles}
              />
              <PreferenceToggleRow
                label={t('preferences.notifyKudos')}
                value={draft.notifyKudos}
                onValueChange={(next) => patchDraft('notifyKudos', next)}
                testID="preferences-switch-notify-kudos"
                colors={colors}
                styles={styles}
              />
              <PreferenceToggleRow
                label={t('preferences.notifyComments')}
                value={draft.notifyComments}
                onValueChange={(next) => patchDraft('notifyComments', next)}
                testID="preferences-switch-notify-comments"
                colors={colors}
                styles={styles}
              />
              <PreferenceToggleRow
                label={t('preferences.notifyFollowers')}
                value={draft.notifyFollowers}
                onValueChange={(next) => patchDraft('notifyFollowers', next)}
                testID="preferences-switch-notify-followers"
                colors={colors}
                styles={styles}
              />
              <PreferenceToggleRow
                label={t('preferences.notifyChallenges')}
                value={draft.notifyChallenges}
                onValueChange={(next) => patchDraft('notifyChallenges', next)}
                testID="preferences-switch-notify-challenges"
                colors={colors}
                styles={styles}
              />
            </Card>

            <Button
              label={t('preferences.saveAction')}
              onPress={() => void handleSave()}
              loading={updateMutation.isPending}
              disabled={!hasChanges || updateMutation.isPending}
              fullWidth
              testID="preferences-save-button"
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
      alignItems: 'flex-start',
    },
    title: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitle: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    card: {
      width: '100%',
      padding: spacing.lg,
      gap: spacing.md,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    chip: {
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.background.primary,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      justifyContent: 'center',
    },
    chipActive: {
      backgroundColor: colors.brand.primary,
      borderColor: colors.brand.primary,
    },
    chipText: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    chipTextActive: {
      color: colors.brand.onPrimary,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    toggleCopy: {
      flex: 1,
      gap: 2,
    },
    toggleLabel: {
      ...typography.scale.body,
      color: colors.text.primary,
    },
    captionText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    intervalBlock: {
      gap: spacing.xs,
      paddingTop: spacing.xs,
    },
    centeredBox: {
      width: '100%',
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      gap: spacing.md,
    },
  });
}
