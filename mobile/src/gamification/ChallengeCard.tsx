import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isValidChallengeId, type ChallengeResponse } from '@/api';
import { Card, Chip, HexBadge, Icon, ProgressBar } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDayMonth } from '@/utils';

import {
  challengeMetricIcon,
  computeChallengeRatio,
  formatChallengeMetricValue,
  formatChallengeParticipants,
  formatChallengeProgress,
} from './challengeLabels';

const BADGE_SIZE = 46;
const ICON_SIZE = 20;

/** Progress of the runner in a challenge, with its reward. */
export function ChallengeProgress({
  challenge,
  testID,
}: {
  challenge: ChallengeResponse;
  testID?: string;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (!challenge.mine) {
    return null;
  }
  const text = formatChallengeProgress(challenge.metric, challenge.mine.progress, challenge.goal);
  return (
    <View style={styles.progress}>
      <ProgressBar
        ratio={computeChallengeRatio(challenge.mine.progress, challenge.goal)}
        accessibilityLabel={text}
        testID={testID}
      />
      <Text style={styles.progressText}>{text}</Text>
    </View>
  );
}

export type ChallengeCardProps = {
  challenge: ChallengeResponse;
  onPress: (challengeId: string) => void;
};

/** One challenge of P-25: the ones of the runner show the progress, the others the goal. */
export function ChallengeCard({ challenge, onPress }: ChallengeCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { mine } = challenge;
  const isCompleted = Boolean(mine?.completedAt);
  const reward = t('challenges.xpBadge', { xp: challenge.xp });
  const goal = t('challenges.goalLine', {
    goal: formatChallengeMetricValue(challenge.metric, challenge.goal),
  });
  const detail = [
    t('challenges.datesRange', {
      start: formatDayMonth(challenge.startsAt),
      end: formatDayMonth(challenge.endsAt),
    }),
    formatChallengeParticipants(challenge.participants),
  ].join(' · ');

  const content = (
    <>
      <View style={styles.header}>
        <HexBadge size={BADGE_SIZE} color={mine ? colors.progress : colors.border.strong}>
          <Icon name={challengeMetricIcon(challenge.metric)} size={ICON_SIZE} />
        </HexBadge>
        <View style={styles.names}>
          <Text style={styles.title}>{challenge.title}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
      </View>
      <ChallengeProgress challenge={challenge} />
      <View style={styles.chips}>
        {isCompleted ? <Chip icon="circle-check" label={t('challenges.completedBadge')} /> : null}
        {mine ? null : <Chip icon="target" label={goal} />}
        <Chip label={reward} />
      </View>
    </>
  );

  const testID = `challenge-card-${challenge.id}`;
  if (!isValidChallengeId(challenge.id)) {
    return (
      <Card style={styles.card} testID={testID}>
        {content}
      </Card>
    );
  }
  return (
    <Card
      style={styles.card}
      onPress={() => onPress(challenge.id)}
      accessibilityLabel={[
        challenge.title,
        detail,
        mine ? formatChallengeProgress(challenge.metric, mine.progress, challenge.goal) : goal,
        ...(isCompleted ? [t('challenges.completedBadge')] : []),
        reward,
      ].join('. ')}
      testID={testID}
    >
      {content}
    </Card>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.md + 2, gap: spacing.md },
    header: { flexDirection: 'row', gap: spacing.md },
    names: { flex: 1 },
    title: { ...typography.scale.titleSm, color: colors.text.primary },
    detail: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    progress: { gap: spacing.xs + 2 },
    progressText: {
      ...typography.scale.bodySm,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
  });
}
