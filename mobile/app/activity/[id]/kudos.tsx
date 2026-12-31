import { useLocalSearchParams, type Href } from 'expo-router';
import React from 'react';

import { useKudosListQuery } from '@/api';
import { SubScreen } from '@/components';
import { t } from '@/i18n';
import { PagedCard, RunnerRow } from '@/social';

// Who gave kudos to an activity (P-11, CTZ-79)
export default function ActivityKudosScreen(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  const kudos = useKudosListQuery(id);

  return (
    <SubScreen
      title={t('social.kudos.title')}
      fallback={`/activity/${id}` as Href}
      testID="activity-kudos-screen"
    >
      <PagedCard
        query={kudos}
        emptyMessage={t('social.kudos.empty')}
        renderItem={(runner) => <RunnerRow key={runner.id} runner={runner} />}
        testID="kudos-list"
      />
    </SubScreen>
  );
}
