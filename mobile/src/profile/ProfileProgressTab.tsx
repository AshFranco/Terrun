import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useMyXpQuery, type MeResponse } from '@/api';
import { ListGroup, ListRow, Notice, SectionTitle, Skeleton } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatActivityDateTime } from '@/utils';

import { formatSignedXp, formatXpReasonLabel, LevelHeading, XpProgressBar } from './XpProgressBar';

const RECENT_XP_MOVEMENTS_LIMIT = 5;

/** P-15, third tab: level, weekly streak and the last XP, with the way to badges and challenges. */
export function ProfileProgressTab({ stats }: { stats: MeResponse['stats'] }): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const xpQuery = useMyXpQuery(RECENT_XP_MOVEMENTS_LIMIT);
  const xp = xpQuery.data;

  return (
    <View style={styles.tab}>
      {xp ? (
        <XpProgressBar
          level={xp.level}
          totalXp={xp.totalXp}
          currentLevelXp={xp.currentLevelXp}
          nextLevelXp={xp.nextLevelXp}
          testID="my-profile-xp-progress"
        />
      ) : (
        <View style={styles.section}>
          <LevelHeading
            level={stats.level}
            totalXp={stats.totalXp}
            testID="my-profile-xp-progress"
          />
          {xpQuery.isError ? (
            <Notice
              icon="alert-circle"
              tone="error"
              message={t('myProfile.xp.loadError')}
              action={{
                label: t('myProfile.xp.retry'),
                onPress: () => void xpQuery.refetch(),
                testID: 'my-profile-xp-retry-button',
              }}
              testID="my-profile-xp-error"
            />
          ) : (
            <View
              accessible
              accessibilityLabel={t('myProfile.xp.loading')}
              testID="my-profile-xp-loading"
            >
              <Skeleton height={10} />
            </View>
          )}
        </View>
      )}

      <ListGroup variant="inset">
        <ListRow
          icon="flame"
          label={t('myProfile.streakLabel')}
          detail={t('myProfile.bestStreakHint', { count: stats.longestStreakWeeks })}
          trailing={
            <Text style={styles.streak} testID="my-profile-streak">
              {t('myProfile.streakWeeksUnit', { count: stats.currentStreakWeeks })}
            </Text>
          }
        />
      </ListGroup>

      {xp ? (
        <View style={styles.section}>
          <SectionTitle>{t('myProfile.xp.recentTitle')}</SectionTitle>
          {xp.items.length === 0 ? (
            <Text style={styles.secondary} testID="my-profile-xp-empty">
              {t('myProfile.xp.emptyMovements')}
            </Text>
          ) : (
            <View>
              {xp.items.map((item, index) => (
                <View
                  key={`${item.createdAt}-${item.reason}-${index}`}
                  style={[styles.movement, index > 0 && styles.movementDivider]}
                  testID={`my-profile-xp-item-${index}`}
                >
                  <View style={styles.movementText}>
                    <Text style={styles.movementReason}>{formatXpReasonLabel(item.reason)}</Text>
                    <Text style={styles.movementDate}>
                      {formatActivityDateTime(item.createdAt)}
                    </Text>
                  </View>
                  <Text style={[styles.amount, item.amount < 0 && styles.amountNegative]}>
                    {formatSignedXp(item.amount)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}

      <ListGroup variant="inset">
        <ListRow
          icon="trophy"
          label={t('myProfile.achievementsAction')}
          onPress={() => router.push('/achievements')}
          testID="my-profile-achievements-button"
        />
        <ListRow
          icon="target"
          label={t('myProfile.challengesAction')}
          onPress={() => router.push('/challenges' as Href)}
          testID="my-profile-challenges-button"
        />
      </ListGroup>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    tab: { gap: spacing.lg },
    section: { gap: spacing.sm },
    secondary: { ...typography.scale.body, color: colors.text.secondary },
    streak: {
      ...typography.scale.titleMd,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    movement: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.sm,
    },
    movementDivider: { borderTopWidth: 1, borderTopColor: colors.border.subtle },
    movementText: { flex: 1 },
    movementReason: { ...typography.scale.body, color: colors.text.primary },
    movementDate: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    amount: {
      ...typography.scale.body,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    amountNegative: { color: colors.text.secondary },
  });
}
