import { useRouter, type Href } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  getUserErrorMessage,
  isValidChallengeId,
  useChallengesQuery,
  type ChallengeResponse,
  type ChallengeStatus,
} from '@/api';
import { Button, EmptyState, PageScreen, SegmentedTabs, Skeleton } from '@/components';
import { CHALLENGE_STATUS_TABS, ChallengeCard, formatChallengeStatusLabel } from '@/gamification';
import { t } from '@/i18n';
import { radius, spacing } from '@/theme';

const SKELETON_CARDS = [0, 1, 2];
const NO_ITEMS: ChallengeResponse[] = [];

/** P-25. */
export default function ChallengesScreen(): React.JSX.Element {
  const router = useRouter();
  const [status, setStatus] = useState<ChallengeStatus>('active');
  const challengesQuery = useChallengesQuery(status);

  const handleOpenChallenge = (challengeId: string) => {
    if (isValidChallengeId(challengeId)) {
      router.push(`/challenge/${challengeId}` as Href);
    }
  };

  const empty = (() => {
    if (challengesQuery.isPending) {
      return (
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('challenges.loading')}
          testID="challenges-loading"
        >
          {SKELETON_CARDS.map((card) => (
            <Skeleton key={card} height={120} borderRadius={radius.tile} />
          ))}
        </View>
      );
    }
    if (challengesQuery.isError) {
      return (
        <EmptyState
          icon="alert-circle"
          title={t('challenges.loadError')}
          message={getUserErrorMessage(challengesQuery.error)}
          testID="challenges-error"
        >
          <Button
            label={t('challenges.retry')}
            onPress={() => void challengesQuery.refetch()}
            fullWidth
            testID="challenges-retry-button"
          />
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon="target"
        title={t('challenges.emptyTitle')}
        message={t('challenges.emptySubtitle')}
        testID="challenges-empty"
      />
    );
  })();

  return (
    <PageScreen
      title={t('challenges.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
      backLabel={t('challenges.back')}
      backTestID="challenges-back-button"
      scrolls={false}
    >
      <View style={styles.tabs}>
        <SegmentedTabs
          options={CHALLENGE_STATUS_TABS.map((tab) => ({
            value: tab,
            label: formatChallengeStatusLabel(tab),
          }))}
          value={status}
          onChange={setStatus}
          testIDPrefix="challenges-tab"
        />
      </View>
      <FlatList
        data={challengesQuery.data ?? NO_ITEMS}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ChallengeCard challenge={item} onPress={handleOpenChallenge} />}
        ListEmptyComponent={empty}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshing={challengesQuery.isRefetching}
        onRefresh={() => void challengesQuery.refetch()}
        testID="challenges-list"
      />
    </PageScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md + 2 },
  list: { flex: 1 },
  listContent: {
    flexGrow: 1,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  loading: { gap: spacing.md },
});
