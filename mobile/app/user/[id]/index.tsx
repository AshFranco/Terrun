import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { ActivityListItemCard } from '@/activities';
import {
  ApiError,
  getUserErrorMessage,
  isValidUserId,
  useBlockUserMutation,
  useFollowMutation,
  useRunnerActivitiesQuery,
  useRunnerQuery,
  useRunnerTerritoryQuery,
  useUserAchievementsQuery,
  type RunnerProfile,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card, SubScreen } from '@/components';
import { t } from '@/i18n';
import { AvatarBadge } from '@/profile';
import { PagedCard } from '@/social';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDistanceKm, formatWholeNumber } from '@/utils';

function followLabel(profile: RunnerProfile): string {
  switch (profile.runner.followStatus) {
    case 'accepted':
      return t('runner.unfollow');
    case 'pending':
      return t('runner.cancelRequest');
    default:
      return t(
        profile.runner.isPrivate
          ? 'runner.request'
          : profile.followsMe
            ? 'runner.followBack'
            : 'runner.follow',
      );
  }
}

// P-16 (CTZ-79): another runner. A private profile only shows the name until the request is accepted
export default function RunnerScreen(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const profileQuery = useRunnerQuery(id);
  const profile = profileQuery.data;
  const canSeeDetails = Boolean(profile?.details);
  const activities = useRunnerActivitiesQuery(id, canSeeDetails);
  const territory = useRunnerTerritoryQuery(id, canSeeDetails);
  const achievements = useUserAchievementsQuery(canSeeDetails ? id : undefined);
  const follow = useFollowMutation(id);
  const block = useBlockUserMutation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isMissing =
    !isValidUserId(id) ||
    (profileQuery.error instanceof ApiError && profileQuery.error.status === 404);

  const toggleFollow = async (current: RunnerProfile) => {
    setErrorMessage(null);
    try {
      await follow.mutateAsync(current.runner.followStatus === null);
    } catch (error) {
      setErrorMessage(getUserErrorMessage(error));
    }
  };

  const blockRunner = async () => {
    setErrorMessage(null);
    try {
      await block.mutateAsync(id);
      // The profile no longer exists for whoever blocks it
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)/feed');
      }
    } catch (error) {
      setErrorMessage(getUserErrorMessage(error));
    }
  };

  const confirmBlock = (handle: string) =>
    Alert.alert(
      t('runner.blockConfirm.title', { handle }),
      t('runner.blockConfirm.message'),
      [
        { text: t('runner.blockConfirm.cancel'), style: 'cancel' },
        { text: t('runner.block'), style: 'destructive', onPress: () => void blockRunner() },
      ],
      { cancelable: true },
    );

  const details = profile?.details;

  return (
    <SubScreen
      title={profile?.runner.displayName ?? t('runner.title')}
      subtitle={profile ? `@${profile.runner.handle}` : undefined}
      fallback="/(tabs)/feed"
      isLoading={!isMissing && profileQuery.isPending}
      errorMessage={
        isMissing
          ? t('runner.notFound')
          : profileQuery.isError
            ? getUserErrorMessage(profileQuery.error)
            : null
      }
      onRetry={isMissing ? undefined : () => void profileQuery.refetch()}
      testID="runner"
    >
      {profile ? (
        <>
          <Card style={styles.card}>
            <View style={styles.identity}>
              <AvatarBadge
                photoUrl={profile.runner.photoUrl}
                displayName={profile.runner.displayName}
                size={72}
              />
              <View style={styles.copy}>
                <Text style={styles.heading}>
                  {t('runner.level', { level: profile.runner.level })}
                </Text>
                {details?.city ? <Text style={styles.body}>{details.city}</Text> : null}
                {profile.followsMe ? (
                  <Text style={styles.body}>{t('runner.followsYou')}</Text>
                ) : null}
              </View>
            </View>
            {details?.bio ? <Text style={styles.body}>{details.bio}</Text> : null}
            {errorMessage ? <AuthBanner message={errorMessage} tone="error" /> : null}
            {profile.isMe ? null : (
              <Button
                label={followLabel(profile)}
                variant={profile.runner.followStatus === null ? 'primary' : 'secondary'}
                onPress={() => void toggleFollow(profile)}
                loading={follow.isPending}
                fullWidth
                testID="runner-follow"
              />
            )}
            {details ? (
              <Button
                label={t('runner.followCounts', {
                  followers: details.followers,
                  following: details.following,
                })}
                variant="ghost"
                onPress={() => router.push(`/user/${id}/followers` as Href)}
                fullWidth
                testID="runner-followers"
              />
            ) : (
              <Text style={styles.body} testID="runner-private">
                {t('runner.private')}
              </Text>
            )}
          </Card>
          {details ? (
            <>
              <Card style={styles.card}>
                <Text style={styles.heading}>{t('runner.stats.title')}</Text>
                {[
                  [t('runner.stats.distance'), formatDistanceKm(details.totalDistanceM)],
                  [t('runner.stats.activities'), formatWholeNumber(details.totalActivities)],
                  [
                    t('runner.stats.zones'),
                    formatWholeNumber(territory.data?.zonesOwned ?? details.zonesOwned),
                  ],
                  [t('runner.stats.streak'), formatWholeNumber(details.currentStreakWeeks)],
                ].map(([label, value]) => (
                  <View key={label} style={styles.stat}>
                    <Text style={styles.body}>{label}</Text>
                    <Text style={styles.value}>{value}</Text>
                  </View>
                ))}
              </Card>
              {achievements.data && achievements.data.length > 0 ? (
                <Card style={styles.card} testID="runner-achievements">
                  <Text style={styles.heading}>{t('runner.achievements')}</Text>
                  <Text style={styles.body}>
                    {achievements.data.map((achievement) => achievement.name).join(' · ')}
                  </Text>
                </Card>
              ) : null}
              <PagedCard
                title={t('runner.activities')}
                query={activities}
                emptyMessage={t('runner.noActivities')}
                renderItem={(activity) => (
                  <ActivityListItemCard
                    key={activity.id}
                    activity={activity}
                    onPress={(activityId) => router.push(`/activity/${activityId}` as Href)}
                  />
                )}
                testID="runner-activities"
              />
            </>
          ) : null}
          {profile.isMe ? null : (
            <View>
              <Button
                label={t('social.report')}
                variant="ghost"
                tone="neutral"
                onPress={() => router.push(`/report?type=user&id=${id}` as Href)}
                fullWidth
                testID="runner-report"
              />
              <Button
                label={t('runner.block')}
                variant="ghost"
                tone="neutral"
                onPress={() => confirmBlock(profile.runner.handle)}
                loading={block.isPending}
                fullWidth
                testID="runner-block"
              />
            </View>
          )}
        </>
      ) : null}
    </SubScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    copy: { flex: 1, gap: spacing.xs },
    heading: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
    stat: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
    value: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
  });
}
