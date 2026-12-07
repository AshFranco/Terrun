import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
import { spacing, typography, uppercaseTracking, useTheme, type ColorPalette } from '@/theme';

import { ZoneDrawing } from './ZoneDrawing';
import {
  zoneConquerorsText,
  zoneDrawingDescription,
  zoneProgressHint,
  zoneProgressText,
  zoneStateMessage,
  zoneStatusLabel,
  zoneTopEmptyText,
  zoneTopTitle,
} from './zoneText';

/** The drawing never grows past this side, even on a tablet (wireframe: max 240 dp). */
const MAX_DRAWING_SIZE = 240;

/**
 * P-13 Zone detail (CTZ-44). Spec and drawing: `docs/producto/wireframes/P-13-detalle-de-zona.md`.
 * Data: `GET /zones/{h3}`; the top's window comes from `GET /settings/public`.
 */
export function ZoneDetailScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ h3?: string }>();
  const h3 = typeof params.h3 === 'string' ? params.h3 : undefined;
  const hasValidH3 = isValidZoneH3(h3);

  const zoneQuery = useZoneDetailQuery(h3);
  const settingsQuery = usePublicSettingsQuery();
  const ownershipWindowDays = settingsQuery.data?.territory.ownershipWindowDays;
  const currentUserId = useSessionStore((state) => state.user?.id);
  const drawingSize = Math.min(width - 2 * spacing.lg, MAX_DRAWING_SIZE);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/map'));

  const header = (
    <View style={styles.header}>
      <Button label={t('zone.back')} variant="ghost" onPress={goBack} testID="zone-back-button" />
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
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <View style={styles.centered}>
          <ActivityIndicator color={colors.brand.primary} testID="zone-loading" />
          <Text style={styles.secondary}>{t('zone.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (zoneQuery.isError || !zoneQuery.data) {
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <Card style={styles.messageCard} testID="zone-load-error">
          <Text style={styles.body} accessibilityRole="alert">
            {t('zone.loadError')}
          </Text>
          <Button
            label={t('zone.retry')}
            onPress={() => void zoneQuery.refetch()}
            testID="zone-retry-button"
          />
        </Card>
      </SafeAreaView>
    );
  }

  const zone: ZoneDetail = zoneQuery.data;
  const conquerors = zoneConquerorsText(zone);

  return (
    <SafeAreaView style={styles.screen}>
      {header}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.drawing}>
          <ZoneDrawing
            zone={zone}
            size={drawingSize}
            accessibilityLabel={zoneDrawingDescription(zone)}
            testID="zone-drawing"
          />
        </View>

        <Text style={styles.progress} testID="zone-progress">
          {zoneProgressText(zone)}
        </Text>
        <Text style={styles.hint} testID="zone-progress-hint">
          {zoneProgressHint(zone)}
        </Text>

        <Card testID="zone-state">
          <Text style={styles.statusLabel} testID="zone-status-label">
            {zoneStatusLabel(zone)}
          </Text>
          <Text style={styles.body} testID="zone-state-message">
            {zoneStateMessage(zone)}
          </Text>
          {conquerors ? <Text style={styles.body}>{conquerors}</Text> : null}
        </Card>

        <Card testID="zone-top">
          <Text style={styles.sectionTitle}>{zoneTopTitle(ownershipWindowDays)}</Text>
          {zone.top.length === 0 ? (
            <Text style={styles.secondary}>{zoneTopEmptyText(ownershipWindowDays)}</Text>
          ) : (
            zone.top.map((runner, index) => {
              const isMe = runner.id === currentUserId;
              const handle = isMe ? `@${runner.handle} ${t('zone.top.you')}` : `@${runner.handle}`;
              return (
                <View key={runner.id} style={styles.topRow} testID={`zone-top-row-${index + 1}`}>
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
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background.primary },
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
    content: { padding: spacing.lg, gap: spacing.lg },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    messageCard: { margin: spacing.lg },
    drawing: { alignItems: 'center' },
    progress: {
      ...typography.scale.titleLg,
      ...typography.tabularNumbers,
      color: colors.text.primary,
      textAlign: 'center',
    },
    hint: { ...typography.scale.body, color: colors.text.secondary, textAlign: 'center' },
    statusLabel: {
      ...typography.scale.label,
      color: colors.brand.primary,
      letterSpacing: uppercaseTracking(typography.scale.label.fontSize),
      textTransform: 'uppercase',
    },
    sectionTitle: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.primary },
    secondary: { ...typography.scale.body, color: colors.text.secondary },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    topRank: { ...typography.scale.body, ...typography.tabularNumbers, color: colors.text.primary },
    topHandle: { ...typography.scale.body, color: colors.text.primary, flex: 1 },
    topPoints: {
      ...typography.scale.body,
      ...typography.tabularNumbers,
      color: colors.text.primary,
      textAlign: 'right',
    },
    mine: { color: colors.brand.primary },
  });
}
