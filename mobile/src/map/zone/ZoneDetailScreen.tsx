import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import {
  ApiError,
  isValidZoneH3,
  usePublicSettingsQuery,
  useZoneDetailQuery,
  type ZoneDetail,
} from '@/api';
import { Button, Card } from '@/components';
import { t } from '@/i18n';
import { useSessionStore } from '@/state';
import {
  icon,
  progressHero,
  radius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
} from '@/theme';

import { ZoneHistory } from './ZoneHistory';
import { ZoneProgress } from './ZoneProgress';
import { toSvgPoints } from './zoneGeometry';
import { pointyHexagon } from './zoneProgressLayout';
import {
  isConquestPending,
  showsConqueredBadge,
  zoneConquerorsText,
  zoneDrawingDescription,
  zoneMessage,
  zoneProgressParts,
  zoneSubtitle,
  zoneTitle,
  zoneTopEmptyText,
  zoneTopTitle,
} from './zoneText';

/** The dotted outline while loading covers about the same area as the 7 cells of the card. */
const LOADING_OUTLINE_RADIUS = 3 * progressHero.cellRadius;
const LOADING_DASH = '7 5';
const BADGE_ICON_SIZE = 16;

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * P-13 Zone detail (CTZ-44), phase 1 with the v2 composition
 * (`docs/producto/wireframes/P-13-alta-fidelidad.md`, D-69; v2 pending Diana's approval): full
 * screen at `zone/[h3]`, without the map and without «Correr aquí» (it waits for CTZ-33). The
 * progress card leads: 7 cells and the visited count, large. Data: `GET /zones/{h3}`; the top's
 * window comes from `GET /settings/public` and the history (CTZ-54) from `GET /zones/{h3}/events`.
 */
export function ZoneDetailScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams<{ h3?: string }>();
  const h3 = typeof params.h3 === 'string' ? params.h3 : undefined;
  const hasValidH3 = isValidZoneH3(h3);

  const zoneQuery = useZoneDetailQuery(h3);
  const settingsQuery = usePublicSettingsQuery();
  const ownershipWindowDays = settingsQuery.data?.territory.ownershipWindowDays;
  const currentUserId = useSessionStore((state) => state.user?.id);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/map'));

  const header = (
    <View style={styles.header}>
      {/* «Volver» in neutral: the only cyan of P-13 is the main button (Diana, 21/12 in #181). */}
      <Button
        label={t('zone.back')}
        variant="ghost"
        tone="neutral"
        onPress={goBack}
        testID="zone-back-button"
      />
      <Text style={styles.headerTitle} accessibilityRole="header">
        {t('zone.title')}
      </Text>
    </View>
  );

  const notFound =
    !hasValidH3 || (zoneQuery.error instanceof ApiError && zoneQuery.error.status === 400);
  if (notFound) {
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <Card style={styles.messageCard} testID="zone-not-found">
          <Text style={styles.body} accessibilityRole="alert">
            {t('zone.notFound')}
          </Text>
          <Button
            label={t('zone.backToMap')}
            variant="secondary"
            onPress={() => router.replace('/(tabs)/map')}
            testID="zone-back-to-map"
          />
        </Card>
      </SafeAreaView>
    );
  }

  if (zoneQuery.isPending) {
    const size = 2 * LOADING_OUTLINE_RADIUS + 2 * icon.stroke;
    const half = size / 2;
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <View style={styles.centered} testID="zone-loading">
          <Svg width={size} height={size}>
            <Polygon
              points={toSvgPoints(pointyHexagon(half, half, LOADING_OUTLINE_RADIUS))}
              fill="none"
              stroke={colors.border.strong}
              strokeWidth={icon.stroke}
              strokeDasharray={LOADING_DASH}
              strokeLinejoin="round"
            />
          </Svg>
          <Text style={styles.secondary}>{t('zone.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (zoneQuery.isError || !zoneQuery.data) {
    // No 7-cell component here, so the screen never suggests "0 de 7" (P-13 design).
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <View style={styles.errorBox} testID="zone-load-error" accessibilityRole="alert">
          <Text style={styles.title}>{t('zone.loadError.title')}</Text>
          <Text style={styles.secondary}>{t('zone.loadError.body')}</Text>
          <Button
            label={t('zone.retry')}
            fullWidth
            onPress={() => void zoneQuery.refetch()}
            testID="zone-retry-button"
          />
        </View>
      </SafeAreaView>
    );
  }

  const zone: ZoneDetail = zoneQuery.data;
  const conquerors = zoneConquerorsText(zone);
  const status = statusIcon(zone, colors);
  const progressParts = zoneProgressParts(zone);

  return (
    <SafeAreaView style={styles.screen}>
      {header}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <View testID={`zone-status-icon-${status.id}`}>
            {status.name === 'hexagon' ? (
              <HexagonIcon color={status.color} />
            ) : (
              <Ionicons name={status.name} size={icon.size} color={status.color} />
            )}
          </View>
          <Text
            style={[styles.title, styles.flexText]}
            numberOfLines={2}
            accessibilityRole="header"
            testID="zone-status-label"
          >
            {zoneTitle(zone)}
          </Text>
          {showsConqueredBadge(zone) ? (
            <View style={styles.badge} testID="zone-conquered-badge">
              <Ionicons
                name="checkmark-circle-outline"
                size={BADGE_ICON_SIZE}
                color={colors.territory.own}
              />
              <Text style={styles.badgeText}>{t('zone.status.conquered')}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.hero} testID="zone-hero">
          <ZoneProgress
            subCells={zone.subCells}
            center={zone.center}
            cellRadius={progressHero.cellRadius}
            accessibilityLabel={zoneDrawingDescription(zone)}
            testID="zone-progress-cells"
          />
          <View
            style={styles.heroText}
            accessible
            accessibilityLabel={zoneSubtitle(zone)}
            testID="zone-progress"
          >
            {zone.myProgress.visitedCells > 0 ? (
              <Text style={styles.caption} testID="zone-progress-owner">
                {t('zone.owner.you')}
              </Text>
            ) : null}
            {/* Three texts on one baseline, not nested: a nested Text would take the body's
                line height on Android and clip the 40 pt number. */}
            <View style={styles.heroCountRow} testID="zone-progress-count">
              {progressParts.before ? (
                <Text style={styles.secondary}>{progressParts.before}</Text>
              ) : null}
              <Text style={styles.heroNumber}>{progressParts.count}</Text>
              <Text style={[styles.secondary, styles.flexText]}>{progressParts.after}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.body} testID="zone-message">
          {zoneMessage(zone)}
        </Text>
        {conquerors ? (
          <Text style={styles.caption} testID="zone-conquerors">
            {conquerors}
          </Text>
        ) : null}

        <View style={styles.topBox} testID="zone-top">
          <Text style={styles.topTitle}>{zoneTopTitle(ownershipWindowDays)}</Text>
          {zone.top.length === 0 ? (
            <Text style={styles.secondary} testID="zone-top-empty">
              {zoneTopEmptyText(ownershipWindowDays)}
            </Text>
          ) : (
            zone.top.map((runner, index) => {
              const isMe = runner.id === currentUserId;
              const handle = isMe ? `@${runner.handle} ${t('zone.top.you')}` : `@${runner.handle}`;
              return (
                <View
                  key={runner.id}
                  style={[styles.topRow, isMe && styles.topRowMine]}
                  testID={`zone-top-row-${index + 1}`}
                >
                  <Text style={[styles.topRank, isMe && styles.mine]}>{index + 1}</Text>
                  <Text style={[styles.topHandle, isMe && styles.mine]} numberOfLines={1}>
                    {handle}
                  </Text>
                  <Text style={[styles.topPoints, isMe && styles.mine]}>
                    {t('zone.top.points', { points: runner.points })}
                  </Text>
                </View>
              );
            })
          )}
        </View>

        <ZoneHistory h3={zone.h3} />
      </ScrollView>
    </SafeAreaView>
  );
}

type StatusIcon = { id: string; name: IoniconName | 'hexagon'; color: string };

/**
 * Icon by state, next to the title (P-13 «Estados»). The design uses Tabler (`hexagon`,
 * `loader-2`, `circle-check`, `clock`, `user`); Tabler is not installed yet, so these are the
 * closest Ionicons, and the hexagon (which Ionicons lacks) is drawn with SVG.
 */
function statusIcon(zone: ZoneDetail, colors: ColorPalette): StatusIcon {
  if (isConquestPending(zone)) {
    return { id: 'pending', name: 'sync-outline', color: colors.territory.own };
  }
  switch (zone.status) {
    case 'free':
      return { id: 'free', name: 'hexagon', color: colors.text.primary };
    case 'in_progress':
      return { id: 'in_progress', name: 'sync-outline', color: colors.text.primary };
    case 'conquered':
      return { id: 'conquered', name: 'checkmark-circle-outline', color: colors.territory.own };
    case 'owned_by_me':
      return { id: 'owned_by_me', name: 'time-outline', color: colors.territory.own };
    case 'owned_by_other':
      return { id: 'owned_by_other', name: 'person-outline', color: colors.territory.other };
  }
}

/** Outline hexagon on the 24 icon grid, with the icon stroke (Tabler `hexagon`). */
function HexagonIcon({ color }: { color: string }): React.JSX.Element {
  const half = icon.size / 2;
  const points = pointyHexagon(half, half, half - icon.stroke);
  return (
    <Svg width={icon.size} height={icon.size}>
      <Polygon
        points={toSvgPoints(points)}
        fill="none"
        stroke={color}
        strokeWidth={icon.stroke}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    // v2: the screen is the sheet (surface) and its cards sit on the page background.
    screen: { flex: 1, backgroundColor: colors.background.surface },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      backgroundColor: colors.background.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.subtle,
    },
    headerTitle: { ...typography.scale.titleMd, color: colors.text.primary },
    content: { padding: spacing.lg, gap: spacing.md },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
    messageCard: { margin: spacing.lg },
    errorBox: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    title: { ...typography.scale.titleLg, color: colors.text.primary },
    flexText: { flex: 1 },
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xl,
      padding: spacing.lg,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
    },
    heroText: { flex: 1, gap: spacing.xs },
    heroCountRow: { flexDirection: 'row', alignItems: 'baseline' },
    heroNumber: {
      ...typography.scale.heroNumber,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.territory.own,
    },
    badgeText: { ...typography.scale.label, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.primary },
    secondary: { ...typography.scale.body, color: colors.text.secondary },
    caption: { ...typography.scale.caption, color: colors.text.secondary },
    topBox: {
      marginTop: spacing.sm,
      padding: spacing.lg,
      gap: spacing.xs,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.background.primary,
    },
    topTitle: { ...typography.scale.caption, color: colors.text.secondary },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
    },
    topRowMine: { backgroundColor: colors.background.elevated },
    topRank: { ...typography.scale.body, ...typography.tabularNumbers, color: colors.text.primary },
    topHandle: { ...typography.scale.body, color: colors.text.primary, flex: 1 },
    topPoints: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
      textAlign: 'right',
    },
    mine: { ...typography.font.bold },
  });
}
