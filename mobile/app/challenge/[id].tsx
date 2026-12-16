import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getUserErrorMessage,
  isValidChallengeId,
  useChallengeDetailQuery,
  useChallengeStandingsQuery,
  useEnrollChallengeMutation,
  useLeaveChallengeMutation,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import {
  computeChallengeRatio,
  formatChallengeMetricValue,
  formatChallengeStatusLabel,
} from '@/gamification';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime } from '@/utils';

export default function ChallengeDetailScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = typeof params.id === 'string' ? params.id : undefined;
  const validId = isValidChallengeId(rawId) ? rawId : undefined;

  const detailQuery = useChallengeDetailQuery(validId);
  const standingsQuery = useChallengeStandingsQuery(validId);
  const enrollMutation = useEnrollChallengeMutation();
  const leaveMutation = useLeaveChallengeMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/challenges' as Href));

  if (!validId) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Button
            label={t('challenges.back')}
            variant="ghost"
            onPress={goBack}
            testID="challenge-detail-back-button"
          />
          <Card style={styles.card} testID="challenge-invalid-id">
            <AuthBanner message={t('challenges.invalidId')} tone="error" />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  const challenge = detailQuery.data;
  const isCompleted = challenge?.mine?.completedAt !== null && challenge?.mine !== null;
  const ratio =
    challenge && challenge.mine
      ? computeChallengeRatio(challenge.mine.progress, challenge.goal)
      : 0;

  const handleEnroll = async () => {
    setActionError(null);
    try {
      await enrollMutation.mutateAsync(validId);
    } catch (error) {
      setActionError(getUserErrorMessage(error));
    }
  };

  const handleLeave = async () => {
    setActionError(null);
    try {
      await leaveMutation.mutateAsync(validId);
    } catch (error) {
      setActionError(getUserErrorMessage(error));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching || standingsQuery.isRefetching}
            onRefresh={() => {
              void detailQuery.refetch();
              void standingsQuery.refetch();
            }}
          />
        }
      >
        <Button
          label={t('challenges.back')}
          variant="ghost"
          onPress={goBack}
          testID="challenge-detail-back-button"
        />

        {detailQuery.isPending ? (
          <View style={styles.centeredBox} testID="challenge-detail-loading">
            <ActivityIndicator size="large" color={colors.brand.primary} />
            <Text style={styles.secondaryText}>{t('challenges.loadingDetail')}</Text>
          </View>
        ) : detailQuery.isError || !challenge ? (
          <Card style={styles.card} testID="challenge-detail-error">
            <AuthBanner message={getUserErrorMessage(detailQuery.error)} tone="error" />
            <Button
              label={t('challenges.retry')}
              onPress={() => void detailQuery.refetch()}
              fullWidth
              testID="challenge-detail-retry-button"
            />
          </Card>
        ) : (
          <>
            <Card style={styles.card} testID="challenge-detail-card">
              <View style={styles.topRow}>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusText}>
                    {formatChallengeStatusLabel(challenge.status)}
                  </Text>
                </View>
                <View style={styles.xpBadge}>
                  <Text style={styles.xpBadgeText}>
                    {t('challenges.xpBadge', { xp: challenge.xp })}
                  </Text>
                </View>
              </View>

              <Text style={styles.screenHeading}>{challenge.title}</Text>
              <Text style={styles.secondaryText}>{challenge.description}</Text>

              <View style={styles.metaGrid}>
                <View style={styles.metaTile}>
                  <Text style={styles.metaLabel}>{t('challenges.goalLabel')}</Text>
                  <Text style={styles.metaValue}>
                    {formatChallengeMetricValue(challenge.metric, challenge.goal)}
                  </Text>
                </View>
                <View style={styles.metaTile}>
                  <Text style={styles.metaLabel}>{t('challenges.participantsLabel')}</Text>
                  <Text style={styles.metaValue} testID="challenge-detail-participants">
                    {challenge.participants}
                  </Text>
                </View>
              </View>

              <Text style={styles.captionText}>
                {t('challenges.datesRange', {
                  start: formatActivityDateTime(challenge.startsAt),
                  end: formatActivityDateTime(challenge.endsAt),
                })}
              </Text>

              {challenge.mine ? (
                <View style={styles.progressSection} testID="challenge-detail-progress">
                  <Text style={styles.sectionTitle}>{t('challenges.myProgressTitle')}</Text>
                  <View
                    style={styles.track}
                    accessibilityRole="progressbar"
                    accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
                  >
                    <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
                  </View>
                  <Text style={styles.progressText}>
                    {`${formatChallengeMetricValue(challenge.metric, challenge.mine.progress)} / ${formatChallengeMetricValue(challenge.metric, challenge.goal)}`}
                  </Text>
                  {isCompleted ? (
                    <Text style={styles.completedText} testID="challenge-detail-completed">
                      {t('challenges.completedBanner')}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {actionError ? (
                <AuthBanner
                  message={actionError}
                  tone="error"
                  testID="challenge-detail-action-error"
                />
              ) : null}

              {challenge.mine === null && challenge.status !== 'finished' ? (
                <Button
                  label={t('challenges.enrollAction')}
                  onPress={() => void handleEnroll()}
                  loading={enrollMutation.isPending}
                  fullWidth
                  testID="challenge-enroll-button"
                />
              ) : null}

              {challenge.mine !== null && !isCompleted && challenge.status !== 'finished' ? (
                <Button
                  label={t('challenges.leaveAction')}
                  variant="secondary"
                  onPress={() => void handleLeave()}
                  loading={leaveMutation.isPending}
                  fullWidth
                  testID="challenge-leave-button"
                />
              ) : null}
            </Card>

            <Card style={styles.card} testID="challenge-standings-card">
              <Text style={styles.sectionTitle}>{t('challenges.standingsTitle')}</Text>
              {standingsQuery.isPending ? (
                <ActivityIndicator size="small" color={colors.brand.primary} />
              ) : standingsQuery.isError ? (
                <View style={styles.errorBox}>
                  <AuthBanner message={getUserErrorMessage(standingsQuery.error)} tone="error" />
                  <Button
                    label={t('challenges.retry')}
                    variant="secondary"
                    onPress={() => void standingsQuery.refetch()}
                    fullWidth
                    testID="challenge-standings-retry-button"
                  />
                </View>
              ) : !standingsQuery.data || standingsQuery.data.length === 0 ? (
                <Text style={styles.secondaryText} testID="challenge-standings-empty">
                  {t('challenges.standingsEmpty')}
                </Text>
              ) : (
                standingsQuery.data.map((row) => (
                  <View
                    key={row.runnerId}
                    style={styles.standingRow}
                    testID={`challenge-standing-${row.rank}`}
                  >
                    <Text style={styles.rankText}>{`#${row.rank}`}</Text>
                    <View style={styles.standingCopy}>
                      <Text style={styles.handleText}>{`@${row.handle}`}</Text>
                      {row.completedAt ? (
                        <Text style={styles.completedText}>{t('challenges.completedBadge')}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.standingProgressText}>
                      {formatChallengeMetricValue(challenge.metric, row.progress)}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          </>
        )}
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
    card: {
      width: '100%',
      padding: spacing.lg,
      gap: spacing.sm,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    statusBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    statusText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    xpBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    xpBadgeText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.brand.onPrimary,
    },
    screenHeading: {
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
    captionText: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    metaGrid: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    metaTile: {
      flex: 1,
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.background.primary,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      gap: 2,
    },
    metaLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    metaValue: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    progressSection: {
      gap: spacing.xs,
      paddingTop: spacing.xs,
    },
    track: {
      height: 10,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: radius.full,
      backgroundColor: colors.brand.primary,
    },
    progressText: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    completedText: {
      ...typography.scale.caption,
      color: colors.brand.primary,
    },
    centeredBox: {
      width: '100%',
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      gap: spacing.md,
    },
    errorBox: {
      gap: spacing.sm,
    },
    standingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border.subtle,
    },
    rankText: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.brand.primary,
      minWidth: 32,
    },
    standingCopy: {
      flex: 1,
      gap: 2,
    },
    handleText: {
      ...typography.scale.body,
      color: colors.text.primary,
    },
    standingProgressText: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
