import { useLocalSearchParams, type Href } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  getUserErrorMessage,
  useAnswerFollowRequestMutation,
  useFollowRequestsQuery,
  useRunnerListQuery,
  type RunnerListKind,
} from '@/api';
import { ChoiceChips } from '@/activities';
import { AuthBanner } from '@/auth';
import { Button, SubScreen } from '@/components';
import { t } from '@/i18n';
import { PagedCard, RunnerRow } from '@/social';
import { useSessionStore } from '@/state';
import { spacing } from '@/theme';

type Tab = RunnerListKind | 'requests';

// P-18 (CTZ-79): followers, following and, only for oneself, the requests to answer
export default function FollowersScreen(): React.JSX.Element {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const isMe = useSessionStore((state) => state.user?.id === id);
  const tabs: Tab[] = isMe ? ['followers', 'following', 'requests'] : ['followers', 'following'];
  const [tab, setTab] = useState<Tab>(tabs.find((item) => item === initialTab) ?? 'followers');

  return (
    <SubScreen title={t('followers.title')} fallback={`/user/${id}` as Href} testID="followers">
      <ChoiceChips
        label={t('followers.show')}
        options={tabs.map((value) => ({ value, label: t(`followers.tabs.${value}`) }))}
        value={tab}
        onChange={setTab}
        testIDPrefix="followers-tab"
      />
      {tab === 'requests' ? <RequestList /> : <RunnerList key={tab} userId={id} kind={tab} />}
    </SubScreen>
  );
}

function RunnerList({ userId, kind }: { userId: string; kind: RunnerListKind }) {
  const query = useRunnerListQuery(userId, kind);
  return (
    <PagedCard
      query={query}
      emptyMessage={t(`followers.empty.${kind}`)}
      renderItem={(runner) => <RunnerRow key={runner.id} runner={runner} />}
      testID="followers-list"
    />
  );
}

function RequestList() {
  const query = useFollowRequestsQuery(true);
  const answer = useAnswerFollowRequestMutation();
  return (
    <PagedCard
      query={query}
      emptyMessage={t('followers.empty.requests')}
      testID="requests-list"
      renderItem={(runner) => (
        <View key={runner.id} style={styles.request}>
          <RunnerRow runner={runner} />
          <View style={styles.answers}>
            <Button
              label={t('followers.accept')}
              accessibilityLabel={t('followers.acceptAccessibility', { handle: runner.handle })}
              onPress={() => answer.mutate({ userId: runner.id, accept: true })}
              disabled={answer.isPending}
              testID={`request-${runner.id}-accept`}
            />
            <Button
              label={t('followers.reject')}
              accessibilityLabel={t('followers.rejectAccessibility', { handle: runner.handle })}
              variant="secondary"
              onPress={() => answer.mutate({ userId: runner.id, accept: false })}
              disabled={answer.isPending}
              testID={`request-${runner.id}-reject`}
            />
          </View>
        </View>
      )}
    >
      {answer.isError ? (
        <AuthBanner message={getUserErrorMessage(answer.error)} tone="error" />
      ) : null}
    </PagedCard>
  );
}

const styles = StyleSheet.create({
  request: { gap: spacing.sm },
  answers: { flexDirection: 'row', gap: spacing.sm },
});
