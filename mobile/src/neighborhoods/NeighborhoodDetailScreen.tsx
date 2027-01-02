import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';

import {
  ApiError,
  getUserErrorMessage,
  isValidNeighborhoodId,
  useMyNeighborhoodsQuery,
  useNeighborhoodDetailQuery,
  type NeighborhoodDetail,
} from '@/api';
import {
  Button,
  EmptyState,
  HeroScreen,
  HexBadge,
  Icon,
  ListGroup,
  ListRow,
  PageScreen,
  SectionTitle,
  Skeleton,
  StandingRow,
  StatGrid,
  StatTile,
} from '@/components';
import { t } from '@/i18n';
import { MapButton } from '@/map/base';
import { useSessionStore } from '@/state';
import { radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatLocalDate } from '@/utils';

import { NeighborhoodMap } from './NeighborhoodMap';

const VISIBLE_MAP = 200;
const CROWN_BADGE = 52;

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

function buildMyCrownHint(detail: NeighborhoodDetail, isRulerMe: boolean): string | null {
  const { ruler, minZonesForRuler, myZonesOwned } = detail;
  if (isRulerMe) {
    return t('neighborhood.mine.hintRuler');
  }
  if (!ruler) {
    // Without zones, what is missing is the minimum that the card of the crown already says
    if (myZonesOwned === 0) {
      return null;
    }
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

/** P-34. */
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
  const back = {
    onBack: goBack,
    backLabel: t('neighborhood.back'),
    backTestID: 'neighborhood-back-button',
  };
  const mapAction = (
    <Button
      label={t('neighborhood.backToMap')}
      onPress={goToMap}
      fullWidth
      testID="neighborhood-back-to-map-button"
    />
  );

  const isNotFoundError =
    detailQuery.error instanceof ApiError &&
    (detailQuery.error.status === 404 || detailQuery.error.status === 400);

  if (!validId || isNotFoundError) {
    return (
      <PageScreen {...back}>
        <EmptyState
          icon="map-pin"
          title={t('neighborhood.notFound')}
          testID="neighborhood-not-found"
        >
          {mapAction}
        </EmptyState>
      </PageScreen>
    );
  }

  if (detailQuery.isPending) {
    return (
      <PageScreen {...back}>
        <View
          style={styles.content}
          accessible
          accessibilityLabel={t('neighborhood.loading')}
          testID="neighborhood-loading"
        >
          <Skeleton width="50%" height={34} />
          <Skeleton height={80} borderRadius={radius.tile} />
          <Skeleton height={80} borderRadius={radius.tile} />
          <Skeleton height={180} borderRadius={radius.tile} />
        </View>
      </PageScreen>
    );
  }

  const detail = detailQuery.data;
  if (detailQuery.isError || !detail) {
    return (
      <PageScreen {...back}>
        <EmptyState
          icon="alert-circle"
          title={t('neighborhood.loadError')}
          message={getUserErrorMessage(detailQuery.error)}
          testID="neighborhood-load-error"
        >
          <Button
            label={t('neighborhood.retry')}
            onPress={() => void detailQuery.refetch()}
            fullWidth
            testID="neighborhood-retry-button"
          />
        </EmptyState>
      </PageScreen>
    );
  }

  const { ruler } = detail;
  const isRulerMe = ruler !== null && ruler.id === currentUserId;
  const hint = buildMyCrownHint(detail, isRulerMe);
  const otherNeighborhoods = (myNeighborhoodsQuery.data ?? []).filter(
    (item) => item.id.toLowerCase() !== detail.id.toLowerCase(),
  );

  const crownTitle = !ruler
    ? t('neighborhood.crown.vacantTitle')
    : isRulerMe
      ? t('neighborhood.crown.mineTitle')
      : t('neighborhood.crown.rulerTitle', { handle: ruler.handle });
  const crownDetail = ruler
    ? t('neighborhood.crown.detail', {
        zones: formatZonesOwnedText(ruler.zonesOwned),
        date: formatLocalDate(ruler.since),
      })
    : t('neighborhood.crown.vacantBody', { minZones: detail.minZonesForRuler });

  return (
    <HeroScreen
      key={detail.id}
      visibleHeight={VISIBLE_MAP}
      renderMap={(height) => (
        <NeighborhoodMap
          geometry={detail.geometry}
          height={height}
          accessibilityLabel={t('neighborhood.boundaryLabel', {
            name: detail.name,
            crownState: crownTitle,
          })}
        />
      )}
      header={
        <View style={styles.header}>
          <MapButton label={back.backLabel} onPress={goBack} testID={back.backTestID}>
            <Icon name="arrow-left" />
          </MapButton>
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={detailQuery.isRefetching}
          onRefresh={() => {
            void detailQuery.refetch();
            void myNeighborhoodsQuery.refetch();
          }}
        />
      }
      footer={mapAction}
    >
      <View style={styles.content}>
        <View>
          <Text style={styles.location}>
            {t('neighborhood.location', { city: detail.city, country: detail.country })}
          </Text>
          <Text style={styles.title} accessibilityRole="header" testID="neighborhood-name">
            {detail.name}
          </Text>
        </View>

        <View style={styles.crown} accessible testID="neighborhood-crown-card">
          <HexBadge
            size={CROWN_BADGE}
            color={ruler ? colors.text.primary : colors.border.strong}
            dashed={!ruler}
          >
            <Icon name="crown" />
          </HexBadge>
          <View style={styles.crownTexts}>
            <Text style={styles.crownTitle} testID="neighborhood-crown-title">
              {crownTitle}
            </Text>
            <Text style={styles.crownDetail} testID="neighborhood-crown-detail">
              {crownDetail}
            </Text>
          </View>
        </View>

        <StatGrid>
          <StatTile
            variant="inset"
            label={t('neighborhood.mine.zonesLabel')}
            value={String(detail.myZonesOwned)}
            testID="neighborhood-my-zones"
          />
          <StatTile
            variant="inset"
            label={t('neighborhood.mine.rankLabel')}
            value={
              detail.myRank !== null
                ? t('neighborhood.mine.rankValue', { rank: detail.myRank })
                : t('neighborhood.mine.unranked')
            }
            testID="neighborhood-my-rank"
          />
        </StatGrid>
        {hint ? (
          <Text style={styles.text} testID="neighborhood-my-hint">
            {hint}
          </Text>
        ) : null}

        <View style={styles.section}>
          <SectionTitle>{t('neighborhood.standings.title')}</SectionTitle>
          {detail.top.length === 0 ? (
            <Text style={styles.text} testID="neighborhood-standings-empty">
              {t('neighborhood.standings.empty')}
            </Text>
          ) : (
            <View>
              {detail.top.map((row) => (
                <StandingRow
                  key={row.id}
                  rank={row.rank}
                  handle={row.handle}
                  isMe={row.id === currentUserId}
                  value={formatZonesShortText(row.zonesOwned)}
                  mark={
                    row.id === ruler?.id
                      ? {
                          icon: 'crown',
                          label: t('neighborhood.crown.markLabel'),
                          testID: `neighborhood-top-crown-${row.rank}`,
                        }
                      : undefined
                  }
                  testID={`neighborhood-top-row-${row.rank}`}
                />
              ))}
            </View>
          )}
        </View>

        {otherNeighborhoods.length > 0 ? (
          <View style={styles.section} testID="neighborhood-other-mine-card">
            <SectionTitle>{t('neighborhood.otherMine.title')}</SectionTitle>
            <ListGroup variant="inset">
              {otherNeighborhoods.map((item) => (
                <ListRow
                  key={item.id}
                  icon={item.isRuler ? 'crown' : 'map-pin'}
                  label={item.name}
                  detail={t(
                    item.isRuler
                      ? 'neighborhood.otherMine.rowSummaryRuler'
                      : 'neighborhood.otherMine.rowSummary',
                    { rank: item.myRank, zones: formatZonesShortText(item.myZonesOwned) },
                  )}
                  onPress={() => router.push(`/neighborhood/${item.id}` as Href)}
                  testID={`neighborhood-other-item-${item.slug}`}
                />
              ))}
            </ListGroup>
          </View>
        ) : null}
      </View>
    </HeroScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    header: { flexDirection: 'row', marginHorizontal: -spacing.sm, paddingTop: spacing.xs },
    content: { gap: spacing.md },
    location: { ...typography.scale.label, color: colors.text.secondary },
    title: { ...typography.scale.headline, color: colors.text.primary },
    crown: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md + 2,
      borderRadius: radius.tile,
      backgroundColor: colors.background.primary,
    },
    crownTexts: { flex: 1 },
    crownTitle: { ...typography.scale.titleSm, color: colors.text.primary },
    crownDetail: {
      ...typography.scale.note,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
    text: { ...typography.scale.body, color: colors.text.secondary },
    section: { gap: spacing.sm, marginTop: spacing.xs },
  });
}
