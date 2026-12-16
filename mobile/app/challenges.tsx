import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getUserErrorMessage,
  isValidChallengeId,
  useChallengesQuery,
  type ChallengeResponse,
  type ChallengeStatus,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { CHALLENGE_STATUS_TABS, ChallengeCard, formatChallengeStatusLabel } from '@/gamification';
import { t } from '@/i18n';
import { layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

export default function ChallengesScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [status, setStatus] = useState<ChallengeStatus>('active');
  const challengesQuery = useChallengesQuery(status);

  const items = useMemo<ChallengeResponse[]>(
    () => challengesQuery.data ?? [],
    [challengesQuery.data],
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));

  const handleOpenChallenge = (challengeId: string) => {
    if (!isValidChallengeId(challengeId)) {
      return;
    }
    router.push(`/challenge/${challengeId}` as Href);
  };

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      <Button
        label={t('challenges.back')}
        variant="ghost"
        onPress={goBack}
        testID="challenges-back-button"
      />
      <Text style={styles.screenHeading}>{t('challenges.title')}</Text>
      <Text style={styles.subtitleText}>{t('challenges.subtitle')}</Text>

      <View style={styles.tabsRow}>
        {CHALLENGE_STATUS_TABS.map((tab) => {
          const active = status === tab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setStatus(tab)}
              style={[styles.tabChip, active ? styles.tabChipActive : undefined]}
              testID={`challenges-tab-${tab}`}
            >
              <Text style={[styles.tabText, active ? styles.tabTextActive : undefined]}>
                {formatChallengeStatusLabel(tab)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (challengesQuery.isPending) {
      return (
        <View style={styles.centeredBox} testID="challenges-loading">
          <ActivityIndicator size="large" color={colors.brand.primary} />
          <Text style={styles.secondaryText}>{t('challenges.loading')}</Text>
        </View>
      );
    }

    if (challengesQuery.isError) {
      return (
        <Card style={styles.stateCard} testID="challenges-error">
          <AuthBanner message={getUserErrorMessage(challengesQuery.error)} tone="error" />
          <Button
            label={t('challenges.retry')}
            onPress={() => void challengesQuery.refetch()}
            fullWidth
            testID="challenges-retry-button"
          />
        </Card>
      );
    }

    return (
      <Card style={styles.stateCard} testID="challenges-empty">
        <Text style={styles.emptyTitle}>{t('challenges.emptyTitle')}</Text>
        <Text style={styles.secondaryText}>{t('challenges.emptySubtitle')}</Text>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ChallengeCard challenge={item} onPress={handleOpenChallenge} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        refreshing={challengesQuery.isRefetching}
        onRefresh={() => void challengesQuery.refetch()}
        testID="challenges-list"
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
      gap: spacing.sm,
      marginBottom: spacing.md,
      alignItems: 'flex-start',
    },
    screenHeading: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    subtitleText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    tabsRow: {
      flexDirection: 'row',
      gap: spacing.xs,
      width: '100%',
      paddingTop: spacing.xs,
    },
    tabChip: {
      flex: 1,
      minHeight: layout.minTouchTargetSize,
      borderRadius: radius.full,
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
    },
    tabChipActive: {
      backgroundColor: colors.brand.primary,
      borderColor: colors.brand.primary,
    },
    tabText: {
      ...typography.scale.label,
      color: colors.text.secondary,
    },
    tabTextActive: {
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
