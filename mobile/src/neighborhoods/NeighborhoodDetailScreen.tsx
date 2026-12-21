import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import {
  ApiError,
  getUserErrorMessage,
  isValidNeighborhoodId,
  useMyNeighborhoodsQuery,
  useNeighborhoodDetailQuery,
  type MyNeighborhoodItem,
  type NeighborhoodDetail,
  type NeighborhoodStanding,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Button, Card } from '@/components';
import { t, type TranslationKey } from '@/i18n';
import { useSessionStore } from '@/state';
import {
  layout,
  opacity,
  radius,
  spacing,
  typography,
  uppercaseTracking,
  useTheme,
  type ColorPalette,
} from '@/theme';

import {
  BOUNDARY_VIEWBOX_HEIGHT,
  BOUNDARY_VIEWBOX_WIDTH,
  buildNeighborhoodSvgPath,
} from './neighborhoodBoundary';

const MONTH_KEYS = [
  'dates.months.jan',
  'dates.months.feb',
  'dates.months.mar',
  'dates.months.apr',
  'dates.months.may',
  'dates.months.jun',
  'dates.months.jul',
  'dates.months.aug',
  'dates.months.sep',
  'dates.months.oct',
  'dates.months.nov',
  'dates.months.dec',
] as const satisfies readonly TranslationKey[];

function formatNeighborhoodDate(isoInstant: string): string {
  const date = new Date(isoInstant);
  if (Number.isNaN(date.getTime())) {
    return isoInstant;
  }
  return t('neighborhood.date', {
    day: date.getDate(),
    month: t(MONTH_KEYS[date.getMonth()] ?? 'dates.months.jan'),
    year: date.getFullYear(),
  });
}

function formatZonesOwnedText(count: number): string {
  return count === 1
    ? t('neighborhood.crown.zonesOne')
    : t('neighborhood.crown.zonesMany', { count });
}

function formatZonesShortText(count: number): string {
  return count === 1
    ? t('neighborhood.standings.zonesShortOne')
    : t('neighborhood.standings.zonesShortMany', { count });
}

function buildMyCrownHint(detail: NeighborhoodDetail, currentUserId: string | null): string {
  const { ruler, minZonesForRuler, myZonesOwned } = detail;
  if (ruler && currentUserId && ruler.id === currentUserId) {
    return t('neighborhood.mine.hintRuler');
  }
  if (!ruler) {
    const needed = Math.max(1, minZonesForRuler - myZonesOwned);
    return needed === 1
      ? t('neighborhood.mine.hintClaimOne')
      : t('neighborhood.mine.hintClaimMany', { count: needed });
  }
  const targetZones = Math.max(minZonesForRuler, ruler.zonesOwned + 1);
  const needed = Math.max(1, targetZones - myZonesOwned);
  return needed === 1
    ? t('neighborhood.mine.hintOvertakeOne')
    : t('neighborhood.mine.hintOvertakeMany', { count: needed });
}

export function NeighborhoodDetailScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = typeof params.id === 'string' ? params.id : undefined;
  const validId = isValidNeighborhoodId(rawId) ? rawId.toLowerCase() : undefined;

  const currentUserId = useSessionStore((state) => state.user?.id ?? null);
  const detailQuery = useNeighborhoodDetailQuery(validId);
  const myNeighborhoodsQuery = useMyNeighborhoodsQuery();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/map' as Href));
  const goToMap = () => router.replace('/(tabs)/map' as Href);

  const isNotFoundError =
    detailQuery.error instanceof ApiError &&
    (detailQuery.error.status === 404 || detailQuery.error.status === 400);

  if (!validId || isNotFoundError) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Button
            label={t('neighborhood.back')}
            variant="ghost"
            onPress={goBack}
            testID="neighborhood-back-button"
          />
          <Card style={styles.card} testID="neighborhood-not-found">
            <Text style={styles.titleText}>{t('neighborhood.notFound')}</Text>
            <Button
              label={t('neighborhood.backToMap')}
              onPress={goToMap}
              fullWidth
              testID="neighborhood-back-to-map-button"
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (detailQuery.isPending) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Button
            label={t('neighborhood.back')}
            variant="ghost"
            onPress={goBack}
            testID="neighborhood-back-button"
          />
          <View style={styles.centeredBox} testID="neighborhood-loading">
            <ActivityIndicator size="large" color={colors.brand.primary} />
            <Text style={styles.secondaryText}>{t('neighborhood.loading')}</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Button
            label={t('neighborhood.back')}
            variant="ghost"
            onPress={goBack}
            testID="neighborhood-back-button"
          />
          <Card style={styles.card} testID="neighborhood-load-error">
            <AuthBanner message={getUserErrorMessage(detailQuery.error)} tone="error" />
            <Button
              label={t('neighborhood.retry')}
              onPress={() => void detailQuery.refetch()}
              fullWidth
              testID="neighborhood-retry-button"
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  const detail = detailQuery.data;
  const ruler = detail.ruler;
  const isRulerMe = Boolean(ruler && currentUserId && ruler.id === currentUserId);
  const svgPath = buildNeighborhoodSvgPath(detail.geometry);
  const otherNeighborhoods: MyNeighborhoodItem[] = (myNeighborhoodsQuery.data ?? []).filter(
    (item) => item.id.toLowerCase() !== detail.id.toLowerCase(),
  );

  const boundaryStroke = !ruler
    ? colors.territory.free
    : isRulerMe
      ? colors.territory.own
      : colors.brand.primary;

  const crownAccessibility = ruler
    ? t('neighborhood.crown.accessibilityActive', {
        handle: ruler.handle,
        count: ruler.zonesOwned,
      })
    : t('neighborhood.crown.accessibilityVacant', { minZones: detail.minZonesForRuler });

  const renderStandingRow = ({ item }: { item: NeighborhoodStanding }) => {
    const isMe = Boolean(currentUserId && item.id === currentUserId);
    const holdsCrown = Boolean(ruler && item.id === ruler.id);

    return (
      <View
        style={[styles.standingRow, isMe && styles.standingRowHighlighted]}
        testID={`neighborhood-top-row-${item.rank}`}
      >
        <Text style={styles.rankCell}>#{item.rank}</Text>
        <View style={styles.runnerCell}>
          <Text style={styles.handleText}>
            @{item.handle}
            {isMe ? ` ${t('neighborhood.standings.youTag')}` : ''}
          </Text>
          {holdsCrown ? (
            <View style={styles.crownTag} testID={`neighborhood-top-crown-${item.rank}`}>
              <Text style={styles.crownTagText}>{t('neighborhood.standings.crownTag')}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.zonesCell}>{formatZonesShortText(item.zonesOwned)}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={detail.top}
        keyExtractor={(item) => item.id}
        renderItem={renderStandingRow}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => {
              void detailQuery.refetch();
              void myNeighborhoodsQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <Button
              label={t('neighborhood.back')}
              variant="ghost"
              onPress={goBack}
              testID="neighborhood-back-button"
            />

            <Card style={styles.card}>
              <Text style={styles.eyebrow}>{t('neighborhood.eyebrow')}</Text>
              <Text style={styles.neighborhoodTitle} testID="neighborhood-name">
                {detail.name}
              </Text>
              <Text style={styles.secondaryText}>
                {t('neighborhood.location', { city: detail.city, country: detail.country })}
              </Text>

              {svgPath ? (
                <View
                  style={styles.boundaryContainer}
                  accessible
                  accessibilityLabel={t('neighborhood.boundaryLabel', {
                    name: detail.name,
                    crownState: crownAccessibility,
                  })}
                  testID="neighborhood-boundary-drawing"
                >
                  <Svg
                    width="100%"
                    height={BOUNDARY_VIEWBOX_HEIGHT}
                    viewBox={`0 0 ${BOUNDARY_VIEWBOX_WIDTH} ${BOUNDARY_VIEWBOX_HEIGHT}`}
                  >
                    <Path
                      d={svgPath}
                      fill={boundaryStroke}
                      fillOpacity={opacity.fillTerritory}
                      fillRule="evenodd"
                      stroke={boundaryStroke}
                      strokeOpacity={opacity.strokeTerritory}
                      strokeWidth={2}
                      strokeDasharray={ruler ? undefined : '6,4'}
                    />
                  </Svg>
                </View>
              ) : null}
            </Card>

            <Card style={styles.card} testID="neighborhood-crown-card">
              <View
                accessible
                accessibilityLabel={crownAccessibility}
                style={styles.crownCardInner}
              >
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.crownBadge,
                      !ruler
                        ? styles.crownBadgeVacant
                        : isRulerMe
                          ? styles.crownBadgeMine
                          : styles.crownBadgeActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.crownBadgeText,
                        ruler && !isRulerMe
                          ? styles.crownBadgeTextOnBrand
                          : styles.crownBadgeTextDefault,
                      ]}
                      testID="neighborhood-crown-badge"
                    >
                      {!ruler
                        ? t('neighborhood.crown.vacantBadge')
                        : isRulerMe
                          ? t('neighborhood.crown.mineBadge')
                          : t('neighborhood.crown.activeBadge')}
                    </Text>
                  </View>
                </View>

                {ruler ? (
                  <View style={styles.crownDetails}>
                    <Text style={styles.rulerHandle} testID="neighborhood-ruler-handle">
                      {isRulerMe
                        ? t('neighborhood.crown.handleWithYou', { handle: ruler.handle })
                        : t('neighborhood.crown.handle', { handle: ruler.handle })}
                    </Text>
                    <Text style={styles.rulerZones} testID="neighborhood-ruler-zones">
                      {formatZonesOwnedText(ruler.zonesOwned)}
                    </Text>
                    <Text style={styles.captionText} testID="neighborhood-ruler-since">
                      {t('neighborhood.crown.since', { date: formatNeighborhoodDate(ruler.since) })}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.secondaryText} testID="neighborhood-crown-vacant-body">
                    {t('neighborhood.crown.vacantBody', { minZones: detail.minZonesForRuler })}
                  </Text>
                )}
              </View>
            </Card>

            <Card style={styles.card} testID="neighborhood-mine-card">
              <Text style={styles.sectionTitle}>{t('neighborhood.mine.title')}</Text>
              <View style={styles.statRow}>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>{t('neighborhood.mine.zonesLabel')}</Text>
                  <Text style={styles.statValue} testID="neighborhood-my-zones">
                    {detail.myZonesOwned}
                  </Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statLabel}>{t('neighborhood.mine.rankLabel')}</Text>
                  <Text style={styles.statValue} testID="neighborhood-my-rank">
                    {detail.myRank !== null
                      ? t('neighborhood.mine.rankValue', { rank: detail.myRank })
                      : t('neighborhood.mine.unranked')}
                  </Text>
                </View>
              </View>
              <Text style={styles.secondaryText} testID="neighborhood-my-hint">
                {buildMyCrownHint(detail, currentUserId)}
              </Text>
            </Card>

            <Text style={styles.sectionTitle}>{t('neighborhood.standings.title')}</Text>
          </View>
        }
        ListEmptyComponent={
          <Card style={styles.card} testID="neighborhood-standings-empty">
            <Text style={styles.secondaryText}>{t('neighborhood.standings.empty')}</Text>
          </Card>
        }
        ListFooterComponent={
          otherNeighborhoods.length > 0 ? (
            <Card style={styles.footerCard} testID="neighborhood-other-mine-card">
              <Text style={styles.sectionTitle}>{t('neighborhood.otherMine.title')}</Text>
              {otherNeighborhoods.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.otherRow}
                  onPress={() => router.push(`/neighborhood/${item.id}` as Href)}
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  testID={`neighborhood-other-item-${item.slug}`}
                >
                  <View style={styles.otherRowCopy}>
                    <Text style={styles.handleText}>{item.name}</Text>
                    <Text style={styles.captionText}>
                      {t('neighborhood.otherMine.rowSummary', {
                        rank: item.myRank,
                        zones: formatZonesShortText(item.myZonesOwned),
                      })}
                    </Text>
                  </View>
                  {item.isRuler ? (
                    <View style={styles.crownTag}>
                      <Text style={styles.crownTagText}>
                        {t('neighborhood.otherMine.crownTag')}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </Card>
          ) : null
        }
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
    content: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    headerStack: {
      gap: spacing.md,
      marginBottom: spacing.xs,
    },
    centeredBox: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    footerCard: {
      marginTop: spacing.md,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    eyebrow: {
      ...typography.scale.caption,
      ...typography.font.bold,
      letterSpacing: uppercaseTracking(typography.size.xs),
      color: colors.brand.primary,
    },
    neighborhoodTitle: {
      ...typography.scale.display,
      color: colors.text.primary,
    },
    titleText: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    sectionTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
    },
    secondaryText: {
      ...typography.scale.body,
      color: colors.text.secondary,
    },
    captionText: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    boundaryContainer: {
      marginTop: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      padding: spacing.sm,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    crownBadge: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    crownBadgeActive: {
      backgroundColor: colors.brand.primary,
      borderColor: colors.brand.primary,
    },
    crownBadgeMine: {
      backgroundColor: colors.background.elevated,
      borderColor: colors.territory.own,
    },
    crownBadgeVacant: {
      backgroundColor: colors.background.elevated,
      borderColor: colors.border.strong,
    },
    crownBadgeText: {
      ...typography.scale.caption,
      ...typography.font.bold,
      letterSpacing: uppercaseTracking(typography.size.xs),
    },
    crownBadgeTextOnBrand: {
      color: colors.brand.onPrimary,
    },
    crownBadgeTextDefault: {
      color: colors.text.primary,
    },
    crownDetails: {
      gap: spacing.xs,
    },
    crownCardInner: {
      gap: spacing.sm,
    },
    rulerHandle: {
      ...typography.scale.titleLg,
      color: colors.text.primary,
    },
    rulerZones: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.brand.primary,
    },
    statRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    statTile: {
      flex: 1,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.background.elevated,
      gap: spacing.xs,
    },
    statLabel: {
      ...typography.scale.caption,
      color: colors.text.secondary,
    },
    statValue: {
      ...typography.scale.titleLg,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    standingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      gap: spacing.md,
    },
    standingRowHighlighted: {
      borderColor: colors.brand.primary,
      backgroundColor: colors.background.elevated,
    },
    rankCell: {
      ...typography.scale.label,
      ...typography.font.bold,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
      minWidth: 32,
    },
    runnerCell: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    handleText: {
      ...typography.scale.label,
      ...typography.font.bold,
      color: colors.text.primary,
    },
    crownTag: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.brand.primary,
    },
    crownTagText: {
      ...typography.scale.caption,
      ...typography.font.bold,
      color: colors.brand.primary,
    },
    zonesCell: {
      ...typography.scale.label,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    otherRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: layout.minTouchTargetSize,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.background.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      gap: spacing.md,
    },
    otherRowCopy: {
      flex: 1,
      gap: 2,
    },
  });
}
