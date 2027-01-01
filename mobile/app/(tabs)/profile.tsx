import { useRouter, type Href } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useLogoutMutation, useMeQuery, type SummaryPeriod } from '@/api';
import {
  Button,
  EmptyState,
  HeroScreen,
  Icon,
  IconButton,
  PageScreen,
  ScreenHeader,
  SegmentedTabs,
  Skeleton,
  type HeroDrawing,
} from '@/components';
import { t } from '@/i18n';
import { AvatarBadge, ProfileProgressTab, ProfileSummaryTab, ProfileTerritoryTab } from '@/profile';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';

type ProfileTab = 'summary' | 'territory' | 'progress';
const TABS: readonly ProfileTab[] = ['summary', 'territory', 'progress'];

const DRAWING: HeroDrawing = {
  height: 232,
  mapOffset: 150,
  origin: [150, 62],
  cells: [
    [0, 0, 'done'],
    [1, 0, 'done'],
    [1, -1, 'done'],
    [2, -1, 'joined'],
  ],
};
const AVATAR_SIZE = 96;
/** How much the avatar goes over the map. */
const AVATAR_OVERLAP = 26;
const LOCK_ICON = 16;

/** P-15. The same data as before, split in three tabs; the settings are behind the gear. */
export default function ProfileScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [tab, setTab] = useState<ProfileTab>('summary');
  const [period, setPeriod] = useState<SummaryPeriod>('week');
  const meQuery = useMeQuery();
  const logoutMutation = useLogoutMutation();

  if (!meQuery.data && !meQuery.isPending) {
    return (
      <PageScreen isTab title={t('screens.profile.title')}>
        <EmptyState icon="user" title={t('myProfile.loadError')} testID="my-profile-error">
          <Button
            label={t('myProfile.retry')}
            onPress={() => void meQuery.refetch()}
            fullWidth
            testID="my-profile-retry-button"
          />
          <Button
            label={t('myProfile.logoutAction')}
            variant="ghost"
            tone="neutral"
            loading={logoutMutation.isPending}
            onPress={() => void logoutMutation.mutateAsync()}
            fullWidth
            testID="my-profile-error-logout-button"
          />
        </EmptyState>
      </PageScreen>
    );
  }

  const me = meQuery.data;
  return (
    <HeroScreen
      isTab
      drawing={DRAWING}
      visibleHeight={104}
      header={
        <ScreenHeader>
          <IconButton
            icon="pencil"
            label={t('myProfile.editProfileAction')}
            onPress={() => router.push('/settings/profile')}
            testID="my-profile-edit-button"
          />
          <IconButton
            icon="settings"
            label={t('settings.title')}
            onPress={() => router.push('/settings' as Href)}
            testID="my-profile-settings-button"
          />
        </ScreenHeader>
      }
    >
      {me ? (
        <>
          <View style={styles.identity}>
            <AvatarBadge
              photoUrl={me.profile.photoUrl}
              displayName={me.profile.displayName}
              size={AVATAR_SIZE}
              testID="my-profile-avatar"
            />
            <View style={styles.names}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
                  {me.profile.displayName}
                </Text>
                {me.profile.isPrivate ? (
                  <View
                    accessible
                    accessibilityLabel={t('myProfile.privateBadge')}
                    testID="my-profile-private"
                  >
                    <Icon name="lock" size={LOCK_ICON} color={colors.text.secondary} />
                  </View>
                ) : null}
              </View>
              <Text style={styles.handle} numberOfLines={1}>
                @{me.profile.handle}
                {me.profile.city ? ` · ${me.profile.city}` : ''}
              </Text>
            </View>
          </View>

          <View style={styles.tabs}>
            <SegmentedTabs
              variant="inset"
              options={TABS.map((value) => ({ value, label: t(`myProfile.tabs.${value}`) }))}
              value={tab}
              onChange={setTab}
              testIDPrefix="my-profile-tab"
            />
          </View>

          {tab === 'summary' ? (
            <ProfileSummaryTab me={me} period={period} onPeriodChange={setPeriod} />
          ) : null}
          {tab === 'territory' ? <ProfileTerritoryTab stats={me.stats} /> : null}
          {tab === 'progress' ? <ProfileProgressTab stats={me.stats} /> : null}
        </>
      ) : (
        <View
          style={styles.loading}
          accessible
          accessibilityLabel={t('myProfile.loading')}
          testID="my-profile-loading"
        >
          <Skeleton width="60%" height={52} />
          <Skeleton height={48} borderRadius={radius.md} />
          <Skeleton height={140} borderRadius={radius.tile} />
          <Skeleton height={76} borderRadius={radius.tile} />
        </View>
      )}
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    identity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md + 2,
      marginTop: -(spacing.xl + AVATAR_OVERLAP),
    },
    names: { flex: 1, paddingTop: AVATAR_OVERLAP },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    name: { ...typography.scale.titleLg, color: colors.text.primary, flexShrink: 1 },
    handle: { ...typography.scale.body, color: colors.text.secondary },
    tabs: { marginTop: spacing.md, marginBottom: spacing.md + 2 },
    loading: { gap: spacing.lg },
  });
}
