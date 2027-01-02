import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import {
  getUserErrorMessage,
  useAchievementsQuery,
  useMeQuery,
  type AchievementResponse,
} from '@/api';
import { Button, Card, EmptyState, Icon, PageScreen, PillSelector, Skeleton } from '@/components';
import {
  ACHIEVEMENT_FILTER_CATEGORIES,
  AchievementBadge,
  AchievementSheet,
  formatAchievementCategoryLabel,
  type AchievementFilterCategory,
} from '@/gamification';
import { t } from '@/i18n';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

const COLUMNS = 3;
const SKELETON_BADGES = [0, 1, 2, 3, 4, 5];
const SKELETON_BADGE = 84;
const NO_ITEMS: AchievementResponse[] = [];

/** P-24. */
export default function AchievementsScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [category, setCategory] = useState<AchievementFilterCategory>('all');
  const [openItem, setOpenItem] = useState<AchievementResponse | null>(null);
  const achievementsQuery = useAchievementsQuery();
  const meQuery = useMeQuery();

  const allItems = achievementsQuery.data ?? NO_ITEMS;
  const items =
    category === 'all' ? allItems : allItems.filter((item) => item.category === category);
  const categories = ACHIEVEMENT_FILTER_CATEGORIES.filter(
    (option) => option === 'all' || allItems.some((item) => item.category === option),
  );
  const stats = meQuery.data?.stats;

  const header = (
    <View style={styles.header}>
      {stats ? (
        <Card style={styles.streak} testID="achievements-streak-card">
          <View style={styles.streakIcon}>
            <Icon name="flame" />
          </View>
          <View style={styles.streakTexts}>
            <Text style={styles.streakValue} testID="achievements-current-streak">
              {t('myProfile.streakWeeksUnit', { count: stats.currentStreakWeeks })}
            </Text>
            <Text style={styles.streakDetail} testID="achievements-longest-streak">
              {t('achievements.streakLine', {
                longest: t('myProfile.streakWeeksUnit', { count: stats.longestStreakWeeks }),
              })}
            </Text>
          </View>
        </Card>
      ) : null}
      {allItems.length > 0 ? (
        <>
          <Text style={styles.summary} testID="achievements-summary">
            {t('achievements.summary', {
              earned: allItems.filter((item) => item.isEarned).length,
              total: allItems.length,
            })}
          </Text>
          <PillSelector
            accessibilityLabel={t('achievements.categoryLabel')}
            options={categories.map((option) => ({
              value: option,
              label: formatAchievementCategoryLabel(option),
            }))}
            value={category}
            onChange={setCategory}
            scrolls
            testIDPrefix="achievements-filter"
          />
        </>
      ) : null}
    </View>
  );

  const empty = (() => {
    if (achievementsQuery.isPending) {
      return (
        <View
          style={styles.skeletons}
          accessible
          accessibilityLabel={t('achievements.loading')}
          testID="achievements-loading"
        >
          {SKELETON_BADGES.map((badge) => (
            <View key={badge} style={styles.skeleton}>
              <Skeleton width={SKELETON_BADGE} height={76} borderRadius={radius.tile} />
              <Skeleton width={72} height={12} />
            </View>
          ))}
        </View>
      );
    }
    if (achievementsQuery.isError) {
      return (
        <EmptyState
          icon="alert-circle"
          title={t('achievements.loadError')}
          message={getUserErrorMessage(achievementsQuery.error)}
          testID="achievements-error"
        >
          <Button
            label={t('achievements.retry')}
            onPress={() => void achievementsQuery.refetch()}
            fullWidth
            testID="achievements-retry-button"
          />
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon="medal"
        title={t('achievements.emptyTitle')}
        message={t('achievements.emptySubtitle')}
        testID="achievements-empty"
      />
    );
  })();

  return (
    <PageScreen
      title={t('achievements.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
      backLabel={t('achievements.back')}
      backTestID="achievements-back-button"
      scrolls={false}
    >
      <FlatList
        data={items}
        numColumns={COLUMNS}
        keyExtractor={(item) => item.code}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <AchievementBadge achievement={item} onPress={setOpenItem} />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshing={achievementsQuery.isRefetching}
        onRefresh={() => {
          void achievementsQuery.refetch();
          void meQuery.refetch();
        }}
        testID="achievements-list"
      />
      <AchievementSheet achievement={openItem} onClose={() => setOpenItem(null)} />
    </PageScreen>
  );
}

const STREAK_ICON = 40;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    list: { flex: 1 },
    listContent: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
    header: { gap: spacing.md, marginBottom: spacing.lg },
    streak: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md + 2,
      padding: spacing.md + 2,
    },
    streakIcon: {
      width: STREAK_ICON,
      height: STREAK_ICON,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background.elevated,
    },
    streakTexts: { flex: 1 },
    streakValue: {
      ...typography.scale.titleMd,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    streakDetail: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    summary: {
      ...typography.scale.titleSm,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    cell: { width: `${100 / COLUMNS}%`, paddingHorizontal: spacing.xs, marginBottom: spacing.lg },
    skeletons: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg },
    skeleton: { width: `${100 / COLUMNS}%`, alignItems: 'center', gap: spacing.sm },
  });
}
