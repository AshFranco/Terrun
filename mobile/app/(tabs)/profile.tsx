import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  useLogoutMutation,
  useMeQuery,
  useMySummaryQuery,
  useMyTerritoryQuery,
  type SummaryPeriod,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { AvatarBadge, PeriodComparisonCard } from '@/profile';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDistanceKm, formatDuration } from '@/utils';

export default function ProfileScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [period, setPeriod] = useState<SummaryPeriod>('week');

  const meQuery = useMeQuery();
  const territoryQuery = useMyTerritoryQuery();
  const summaryQuery = useMySummaryQuery(period);
  const logoutMutation = useLogoutMutation();

  if (meQuery.isPending) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <ActivityIndicator size="large" color={colors.brand.primary} testID="my-profile-loading" />
        <Text style={styles.secondaryText}>{t('myProfile.loading')}</Text>
      </SafeAreaView>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return (
      <SafeAreaView style={styles.centeredScreen}>
        <Card style={styles.errorCard}>
          <AuthBanner message={t('myProfile.loadError')} tone="error" />
          <Button
            label={t('myProfile.retry')}
            onPress={() => void meQuery.refetch()}
            fullWidth
            testID="my-profile-retry-button"
          />
          <Button
            label={t('myProfile.logoutAction')}
            variant="ghost"
            loading={logoutMutation.isPending}
            onPress={() => void logoutMutation.mutateAsync()}
            fullWidth
            testID="my-profile-error-logout-button"
          />
        </Card>
      </SafeAreaView>
    );
  }

  const { user, profile, stats } = meQuery.data;
  const territory = territoryQuery.data;
  const locationLine = [profile.city, profile.country].filter(Boolean).join(', ');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.screenHeading}>{t('screens.profile.title')}</Text>

        {!user.isEmailVerified ? (
          <Card style={styles.card} testID="my-profile-unverified-card">
            <AuthBanner message={t('myProfile.unverifiedBanner')} tone="info" />
            <Button
              label={t('myProfile.verifyEmailAction')}
              variant="secondary"
              onPress={() =>
                router.push({ pathname: '/(auth)/verify-email', params: { email: user.email } })
              }
              fullWidth
              testID="my-profile-verify-email-button"
            />
          </Card>
        ) : null}

        <Card style={styles.card}>
          <View style={styles.headerRow}>
            <AvatarBadge
              photoUrl={profile.photoUrl}
              displayName={profile.displayName}
              size={72}
              testID="my-profile-avatar"
            />
            <View style={styles.identityColumn}>
              <Text style={styles.displayName}>{profile.displayName}</Text>
              <Text style={styles.handleText}>@{profile.handle}</Text>
              {locationLine.length > 0 ? (
                <Text style={styles.captionText}>{locationLine}</Text>
              ) : null}
              {profile.isPrivate ? (
                <View style={styles.privateBadge}>
                  <Text style={styles.privateBadgeText}>{t('myProfile.privateBadge')}</Text>
                </View>
              ) : null}
            </View>
          </View>
          <Text style={styles.secondaryText}>
            {profile.bio && profile.bio.trim().length > 0 ? profile.bio : t('myProfile.emptyBio')}
          </Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>{t('myProfile.progressionTitle')}</Text>
          <View style={styles.statRow}>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>{t('myProfile.levelLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-level">
                {stats.level}
              </Text>
            </View>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>{t('myProfile.xpLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-xp">
                {stats.totalXp}
              </Text>
            </View>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>{t('myProfile.streakLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-streak">
                {t('myProfile.streakWeeksUnit', { count: stats.currentStreakWeeks })}
              </Text>
              <Text style={styles.captionText}>
                {t('myProfile.bestStreakHint', { count: stats.longestStreakWeeks })}
              </Text>
            </View>
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>{t('myProfile.careerTitle')}</Text>
          {stats.totalActivities === 0 ? (
            <Text style={styles.secondaryText} testID="my-profile-empty-career">
              {t('myProfile.emptyCareer')}
            </Text>
          ) : null}
          <View style={styles.statRow}>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>{t('myProfile.totalActivitiesLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-total-activities">
                {stats.totalActivities}
              </Text>
            </View>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>{t('myProfile.totalDistanceLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-total-distance">
                {formatDistanceKm(stats.totalDistanceM)}
              </Text>
            </View>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>{t('myProfile.totalTimeLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-total-time">
                {formatDuration(stats.totalTimeS)}
              </Text>
            </View>
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>{t('myProfile.territoryTitle')}</Text>
          <View style={styles.territoryGrid}>
            <View style={styles.territoryTile}>
              <Text style={styles.statLabel}>{t('myProfile.zonesConqueredLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-zones-conquered">
                {territory ? territory.zonesConquered : stats.zonesConquered}
              </Text>
            </View>
            <View style={styles.territoryTile}>
              <Text style={styles.statLabel}>{t('myProfile.zonesOwnedLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-zones-owned">
                {territory ? territory.zonesOwned : stats.zonesOwned}
              </Text>
            </View>
            <View style={styles.territoryTile}>
              <Text style={styles.statLabel}>{t('myProfile.zonesInProgressLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-zones-progress">
                {territory ? territory.zonesInProgress : '—'}
              </Text>
            </View>
            <View style={styles.territoryTile}>
              <Text style={styles.statLabel}>{t('myProfile.zonesAtRiskLabel')}</Text>
              <Text style={styles.statValue} testID="my-profile-zones-risk">
                {territory ? territory.zonesAtRisk : '—'}
              </Text>
            </View>
          </View>
          <Text style={styles.captionText}>
            {t('myProfile.totalStealsLabel')}: {stats.totalSteals}
          </Text>
        </Card>

        <PeriodComparisonCard
          period={period}
          onSelectPeriod={setPeriod}
          summary={summaryQuery.data}
          isLoading={summaryQuery.isPending}
          isError={summaryQuery.isError}
          onRetry={() => void summaryQuery.refetch()}
        />

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>{t('myProfile.actionsTitle')}</Text>
          <Button
            label={t('myProfile.historyAction')}
            variant="secondary"
            onPress={() => router.push('/profile/activities')}
            fullWidth
            testID="my-profile-history-button"
          />
          <Button
            label={t('myProfile.editProfileAction')}
            variant="secondary"
            onPress={() => router.push('/settings/profile')}
            fullWidth
            testID="my-profile-edit-button"
          />
          <Button
            label={t('myProfile.preferencesAction')}
            variant="secondary"
            onPress={() => router.push('/settings/preferences')}
            fullWidth
            testID="my-profile-preferences-button"
          />
          <Button
            label={t('myProfile.logoutAction')}
            variant="ghost"
            loading={logoutMutation.isPending}
            onPress={() => void logoutMutation.mutateAsync()}
            fullWidth
            testID="my-profile-logout-button"
          />
        </Card>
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
      padding: spacing.lg,
      gap: spacing.md,
    },
    scrollContent: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    screenHeading: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
    },
    identityColumn: {
      flex: 1,
      gap: spacing.xs,
    },
    displayName: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    handleText: {
      ...typography.scale.label,
      color: colors.brand.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    captionText: {
      ...typography.scale.caption,
      fontVariant: [...typography.tabularNumbers.fontVariant],
      color: colors.text.secondary,
    },
    privateBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.strong,
      backgroundColor: colors.background.primary,
    },
    privateBadgeText: {
      ...typography.scale.caption,
      color: colors.text.primary,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    statRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statTile: {
      flex: 1,
      padding: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
      gap: spacing.xs,
    },
    statLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    statValue: {
      ...typography.scale.titleMd,
      fontVariant: [...typography.tabularNumbers.fontVariant],
      color: colors.text.primary,
    },
    territoryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    territoryTile: {
      width: '48%',
      flexGrow: 1,
      padding: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
      gap: spacing.xs,
    },
  });
}
