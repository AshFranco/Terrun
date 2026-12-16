import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getUserErrorMessage,
  useAchievementsQuery,
  useMeQuery,
  useMyXpQuery,
  type AchievementResponse,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import {
  ACHIEVEMENT_FILTER_CATEGORIES,
  AchievementCard,
  formatAchievementCategoryLabel,
  type AchievementFilterCategory,
} from '@/gamification';
import { t } from '@/i18n';
import { XpProgressBar } from '@/profile';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function AchievementsScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selectedCategory, setSelectedCategory] = useState<AchievementFilterCategory>('all');

  const achievementsQuery = useAchievementsQuery();
  const xpQuery = useMyXpQuery(5);
  const meQuery = useMeQuery();

  const allItems = useMemo<AchievementResponse[]>(
    () => achievementsQuery.data ?? [],
    [achievementsQuery.data],
  );

  const earnedCount = useMemo(() => allItems.filter((item) => item.isEarned).length, [allItems]);

  const filteredItems = useMemo(
    () =>
      selectedCategory === 'all'
        ? allItems
        : allItems.filter((item) => item.category === selectedCategory),
    [allItems, selectedCategory],
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      <Button
        label={t('achievements.back')}
        variant="ghost"
        onPress={goBack}
        testID="achievements-back-button"
      />
      <Text style={styles.screenHeading}>{t('achievements.title')}</Text>
      <Text style={styles.subtitleText} testID="achievements-summary">
        {t('achievements.summary', { earned: earnedCount, total: allItems.length })}
      </Text>

      {xpQuery.data ? (
        <Card style={styles.card}>
          <XpProgressBar
            level={xpQuery.data.level}
            totalXp={xpQuery.data.totalXp}
            currentLevelXp={xpQuery.data.currentLevelXp}
            nextLevelXp={xpQuery.data.nextLevelXp}
          />
        </Card>
      ) : null}

      {meQuery.data ? (
        <Card style={styles.card} testID="achievements-streak-card">
          <Text style={styles.sectionTitle}>{t('achievements.streakTitle')}</Text>
          <View style={styles.streakRow}>
            <View style={styles.streakTile}>
              <Text style={styles.statLabel}>{t('achievements.currentStreakLabel')}</Text>
              <Text style={styles.statValue} testID="achievements-current-streak">
                {t('myProfile.streakWeeksUnit', {
                  count: meQuery.data.stats.currentStreakWeeks,
                })}
              </Text>
            </View>
            <View style={styles.streakTile}>
              <Text style={styles.statLabel}>{t('achievements.longestStreakLabel')}</Text>
              <Text style={styles.statValue} testID="achievements-longest-streak">
                {t('myProfile.streakWeeksUnit', {
                  count: meQuery.data.stats.longestStreakWeeks,
                })}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {ACHIEVEMENT_FILTER_CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          return (
            <Pressable
              key={category}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setSelectedCategory(category)}
              style={[styles.filterChip, active ? styles.filterChipActive : undefined]}
              testID={`achievements-filter-${category}`}
            >
              <Text
                style={[styles.filterChipText, active ? styles.filterChipTextActive : undefined]}
              >
                {formatAchievementCategoryLabel(category)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderEmpty = () => {
    if (achievementsQuery.isPending) {
      return (
        <View style={styles.centeredBox} testID="achievements-loading">
          <ActivityIndicator size="large" color={colors.brand.primary} />
          <Text style={styles.secondaryText}>{t('achievements.loading')}</Text>
        </View>
      );
    }

    if (achievementsQuery.isError) {
      return (
        <Card style={styles.stateCard} testID="achievements-error">
          <AuthBanner message={getUserErrorMessage(achievementsQuery.error)} tone="error" />
          <Button
            label={t('achievements.retry')}
            onPress={() => void achievementsQuery.refetch()}
            fullWidth
            testID="achievements-retry-button"
          />
        </Card>
      );
    }

    return (
      <Card style={styles.stateCard} testID="achievements-empty">
        <Text style={styles.emptyTitle}>{t('achievements.emptyTitle')}</Text>
        <Text style={styles.secondaryText}>{t('achievements.emptySubtitle')}</Text>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.code}
        renderItem={({ item }) => <AchievementCard achievement={item} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        refreshing={achievementsQuery.isRefetching}
        onRefresh={() => {
          void achievementsQuery.refetch();
          void xpQuery.refetch();
          void meQuery.refetch();
        }}
        testID="achievements-list"
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    listContent: {
      padding: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    headerBlock: {
      gap: spacing.md,
      marginBottom: spacing.md,
      alignItems: 'flex-start',
    },
    screenHeading: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitleText: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    card: {
      width: '100%',
      padding: spacing.lg,
      gap: spacing.sm,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    streakRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    streakTile: {
      flex: 1,
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.background.primary,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      gap: 2,
    },
    statLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    statValue: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    filterRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    filterChip: {
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      justifyContent: 'center',
    },
    filterChipActive: {
      backgroundColor: colors.brand.primary,
      borderColor: colors.brand.primary,
    },
    filterChipText: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
    filterChipTextActive: {
      color: colors.brand.onPrimary,
    },
    separator: {
      height: spacing.md,
    },
    centeredBox: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      gap: spacing.md,
    },
    stateCard: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    emptyTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
  });
}
