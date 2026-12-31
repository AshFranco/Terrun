import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  COMMENT_MAX_LENGTH,
  getUserErrorMessage,
  useCommentsQuery,
  useCreateCommentMutation,
  useDeleteCommentMutation,
  useKudosMutation,
  type ActivityResponse,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime } from '@/utils';

import { PagedCard } from './PagedCard';
import { RunnerRow } from './RunnerRow';

/** Kudos and comments of an activity (P-11, CTZ-79). */
export function ActivitySocialCard({
  activity,
}: {
  activity: ActivityResponse;
}): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const kudos = useKudosMutation(activity.id);
  const comments = useCommentsQuery(activity.id);
  const createComment = useCreateCommentMutation(activity.id);
  const deleteComment = useDeleteCommentMutation(activity.id);
  const [body, setBody] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    setErrorMessage(null);
    try {
      await action();
      return true;
    } catch (error) {
      setErrorMessage(getUserErrorMessage(error));
      return false;
    }
  };

  const send = async () => {
    if (await run(() => createComment.mutateAsync(body.trim()))) {
      setBody('');
    }
  };

  return (
    <>
      <Card style={styles.card} testID="activity-kudos">
        <Text style={styles.heading}>
          {t('social.kudos.count', { count: activity.kudosCount })}
        </Text>
        {activity.isOwner ? null : (
          <Button
            label={t(activity.hasMyKudos ? 'social.kudos.remove' : 'social.kudos.give')}
            variant={activity.hasMyKudos ? 'secondary' : 'primary'}
            onPress={() => kudos.mutate(!activity.hasMyKudos)}
            loading={kudos.isPending}
            fullWidth
            testID="activity-kudos-button"
          />
        )}
        {activity.kudosCount > 0 ? (
          <Button
            label={t('social.kudos.see')}
            variant="ghost"
            onPress={() => router.push(`/activity/${activity.id}/kudos` as Href)}
            fullWidth
            testID="activity-kudos-list"
          />
        ) : null}
        {kudos.isError ? (
          <AuthBanner message={getUserErrorMessage(kudos.error)} tone="error" />
        ) : null}
      </Card>
      <PagedCard
        title={t('social.comments.title', { count: activity.commentCount })}
        query={comments}
        emptyMessage={t('social.comments.empty')}
        testID="activity-comments"
        renderItem={(comment) => (
          <View key={comment.id} style={styles.comment}>
            <RunnerRow runner={comment.author} />
            <Text style={styles.body}>{comment.body}</Text>
            <View style={styles.commentFooter}>
              <Text style={styles.caption}>{formatActivityDateTime(comment.createdAt)}</Text>
              {comment.canDelete ? (
                <Button
                  label={t('social.comments.delete')}
                  accessibilityLabel={t('social.comments.deleteAccessibility', {
                    handle: comment.author.handle,
                  })}
                  variant="ghost"
                  tone="neutral"
                  onPress={() => void run(() => deleteComment.mutateAsync(comment.id))}
                  disabled={deleteComment.isPending}
                  testID={`comment-${comment.id}-delete`}
                />
              ) : (
                <Button
                  label={t('social.report')}
                  accessibilityLabel={t('social.comments.reportAccessibility', {
                    handle: comment.author.handle,
                  })}
                  variant="ghost"
                  tone="neutral"
                  onPress={() => router.push(`/report?type=comment&id=${comment.id}` as Href)}
                  testID={`comment-${comment.id}-report`}
                />
              )}
            </View>
          </View>
        )}
      >
        <TextField
          label={t('social.comments.label')}
          placeholder={t('social.comments.placeholder')}
          value={body}
          onChangeText={setBody}
          maxLength={COMMENT_MAX_LENGTH}
          multiline
          testID="comment-body"
        />
        <Button
          label={t('social.comments.send')}
          onPress={() => void send()}
          disabled={body.trim().length === 0}
          loading={createComment.isPending}
          fullWidth
          testID="comment-send"
        />
        {errorMessage ? (
          <AuthBanner message={errorMessage} tone="error" testID="comments-error" />
        ) : null}
      </PagedCard>
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    heading: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.primary },
    caption: { ...typography.scale.caption, color: colors.text.secondary },
    comment: { gap: spacing.xs },
    commentFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
  });
}
