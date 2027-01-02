import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';

import {
  getUserErrorMessage,
  isValidChallengeId,
  useChallengeDetailQuery,
  useChallengeStandingsQuery,
  useEnrollChallengeMutation,
  useLeaveChallengeMutation,
} from '@/api';
import {
  Button,
  Chip,
  EmptyState,
  HeroScreen,
  Icon,
  Notice,
  PageScreen,
  ScreenHeader,
  SectionTitle,
  Skeleton,
  STANDING_BADGE_SIZE,
  StandingRow,
  StatGrid,
  StatTile,
  type HeroDrawing,
} from '@/components';
import {
  ChallengeProgress,
  formatChallengeMetricValue,
  formatChallengeParticipants,
} from '@/gamification';
import { t } from '@/i18n';
import { useSessionStore } from '@/state';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDayMonth } from '@/utils';

const DRAWING: HeroDrawing = {
  height: 184,
  mapOffset: 0,
  cells: [
    [0, 0, 'done'],
    [1, 0, 'done'],
    [1, -1, 'done'],
    [2, -1, 'joined'],
  ],
  origin: [170, 105],
};
const VISIBLE_MAP = 150;
const SKELETON_ROWS = [0, 1, 2];

/** P-26. */
export default function ChallengeDetailScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const myId = useSessionStore((state) => state.user?.id);

  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = typeof params.id === 'string' ? params.id : undefined;
  const validId = isValidChallengeId(rawId) ? rawId : undefined;

  const detailQuery = useChallengeDetailQuery(validId);
  const standingsQuery = useChallengeStandingsQuery(validId);
  const enrollMutation = useEnrollChallengeMutation();
  const leaveMutation = useLeaveChallengeMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/challenges' as Href));
  const back = {
    onBack: goBack,
    backLabel: t('challenges.back'),
    backTestID: 'challenge-detail-back-button',
  };

  if (!validId) {
    return (
      <PageScreen {...back}>
        <EmptyState icon="search" title={t('challenges.invalidId')} testID="challenge-invalid-id" />
      </PageScreen>
    );
  }

  if (detailQuery.isPending) {
    return (
      <PageScreen {...back}>
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('challenges.loadingDetail')}
          testID="challenge-detail-loading"
        >
          <Skeleton width="80%" height={30} />
          <Skeleton width="60%" height={30} borderRadius={radius.full} />
          <Skeleton height={96} borderRadius={radius.tile} />
          <Skeleton height={160} borderRadius={radius.tile} />
        </View>
      </PageScreen>
    );
  }

  const challenge = detailQuery.data;
  if (detailQuery.isError || !challenge) {
    return (
      <PageScreen {...back}>
        <EmptyState
          icon="alert-circle"
          title={t('challenges.detailLoadError')}
          message={getUserErrorMessage(detailQuery.error)}
          testID="challenge-detail-error"
        >
          <Button
            label={t('challenges.retry')}
            onPress={() => void detailQuery.refetch()}
            fullWidth
            testID="challenge-detail-retry-button"
          />
        </EmptyState>
      </PageScreen>
    );
  }

  const { mine } = challenge;
  const isCompleted = Boolean(mine?.completedAt);
  const isFinished = challenge.status === 'finished';
  const reward = t('challenges.xpBadge', { xp: challenge.xp });

  const run = async (action: (id: string) => Promise<unknown>) => {
    setActionError(null);
    try {
      await action(validId);
    } catch (error) {
      setActionError(getUserErrorMessage(error));
    }
  };

  const action =
    isCompleted || isFinished ? (
      <Button
        label={t('challenges.backToList')}
        variant="secondary"
        tone="neutral"
        onPress={goBack}
        fullWidth
        testID="challenge-back-to-list-button"
      />
    ) : mine ? (
      <Button
        label={t('challenges.leaveAction')}
        variant="ghost"
        tone="neutral"
        onPress={() => void run(leaveMutation.mutateAsync)}
        loading={leaveMutation.isPending}
        fullWidth
        testID="challenge-leave-button"
      />
    ) : (
      <Button
        label={t('challenges.enrollAction')}
        onPress={() => void run(enrollMutation.mutateAsync)}
        loading={enrollMutation.isPending}
        fullWidth
        testID="challenge-enroll-button"
      />
    );

  return (
    <HeroScreen
      drawing={DRAWING}
      visibleHeight={VISIBLE_MAP}
      header={<ScreenHeader {...back} />}
      refreshControl={
        <RefreshControl
          refreshing={detailQuery.isRefetching || standingsQuery.isRefetching}
          onRefresh={() => {
            void detailQuery.refetch();
            void standingsQuery.refetch();
          }}
        />
      }
      footer={
        <>
          {actionError ? (
            <Notice
              icon="alert-circle"
              tone="error"
              variant="inset"
              message={actionError}
              isAlert
              testID="challenge-detail-action-error"
            />
          ) : null}
          {action}
        </>
      }
    >
      <View style={styles.content}>
        {isCompleted ? (
          <View style={styles.completedIcon}>
            <Icon name="circle-check" color={colors.success} />
          </View>
        ) : null}
        <View>
          <Text style={styles.title} accessibilityRole="header">
            {challenge.title}
          </Text>
          <Text
            style={styles.description}
            testID={isCompleted ? 'challenge-detail-completed' : undefined}
          >
            {isCompleted ? t('challenges.completedBanner') : challenge.description}
          </Text>
        </View>

        {isCompleted ? null : (
          <View style={styles.chips}>
            <Chip
              icon="calendar"
              label={t('challenges.datesChip', {
                start: formatDayMonth(challenge.startsAt),
                end: formatDayMonth(challenge.endsAt),
              })}
            />
            <Chip
              icon="users"
              label={formatChallengeParticipants(challenge.participants)}
              testID="challenge-detail-participants"
            />
          </View>
        )}

        {mine ? (
          <View style={styles.progress} testID="challenge-detail-progress">
            <View style={styles.progressHeader}>
              <Text style={styles.progressTitle}>{t('challenges.myProgressTitle')}</Text>
              <Text style={styles.reward}>{reward}</Text>
            </View>
            <ChallengeProgress challenge={challenge} />
          </View>
        ) : (
          <StatGrid>
            <StatTile
              variant="inset"
              icon="target"
              label={t('challenges.goalLabel')}
              value={formatChallengeMetricValue(challenge.metric, challenge.goal)}
            />
            <StatTile
              variant="inset"
              icon="trophy"
              label={t('challenges.rewardLabel')}
              value={reward}
            />
          </StatGrid>
        )}

        <View testID="challenge-standings-card">
          <SectionTitle>{t('challenges.standingsTitle')}</SectionTitle>
          {standingsQuery.isPending ? (
            <View style={styles.standingsLoading}>
              {SKELETON_ROWS.map((row) => (
                <Skeleton key={row} height={STANDING_BADGE_SIZE} borderRadius={radius.md} />
              ))}
            </View>
          ) : standingsQuery.isError ? (
            <Notice
              icon="alert-circle"
              tone="error"
              variant="inset"
              message={getUserErrorMessage(standingsQuery.error)}
              action={{
                label: t('challenges.retry'),
                onPress: () => void standingsQuery.refetch(),
                testID: 'challenge-standings-retry-button',
              }}
            />
          ) : standingsQuery.data.length === 0 ? (
            <Text style={styles.description} testID="challenge-standings-empty">
              {t('challenges.standingsEmpty')}
            </Text>
          ) : (
            standingsQuery.data.map((row) => (
              <StandingRow
                key={row.runnerId}
                rank={row.rank}
                handle={row.handle}
                isMe={row.runnerId === myId}
                value={formatChallengeMetricValue(challenge.metric, row.progress)}
                detail={row.completedAt ? t('challenges.completedBadge') : undefined}
                testID={`challenge-standing-${row.rank}`}
              />
            ))
          )}
        </View>
      </View>
    </HeroScreen>
  );
}

const COMPLETED_ICON = 52;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    loading: { gap: spacing.lg },
    content: { gap: spacing.md + 2 },
    completedIcon: {
      width: COMPLETED_ICON,
      height: COMPLETED_ICON,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background.elevated,
    },
    title: { ...typography.scale.titleXl, color: colors.text.primary },
    description: {
      ...typography.scale.body,
      color: colors.text.secondary,
      marginTop: spacing.xs,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    progress: {
      padding: spacing.md + 2,
      gap: spacing.sm + 2,
      borderRadius: radius.tile,
      backgroundColor: colors.background.primary,
    },
    progressHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
    progressTitle: { ...typography.scale.titleSm, color: colors.text.primary },
    reward: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    standingsLoading: { gap: spacing.sm, marginTop: spacing.sm },
  });
}
