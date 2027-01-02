import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  ConfirmDialog,
  StatusHexagon,
  type StatusHexagonVariant,
} from '@/components';
import { t } from '@/i18n';
import { icon, layout, radius, spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatDistanceKm } from '@/utils/formatMetrics';
import {
  formatRunClock,
  formatRunDistance,
  formatRunPace,
  RUN_DISTANCE_UNIT,
  RUN_PACE_UNIT,
} from '@/utils/formatRun';

import type { AutoPauseSettings } from './recordingSession';
import type { RunViewKind } from './recordingView';
import { useRecordingScreen, type RecordScreenDependencies } from './useRecordingScreen';

export type RecordScreenProps = {
  userId: string | null;
  autoPause: AutoPauseSettings;
  dependencies: RecordScreenDependencies;
  /** Opens P-06 (`from=record`); it explains the permission and sends to Settings if needed. */
  onOpenPermissions: () => void;
  /** The run was saved as finished and can be uploaded (CTZ-34). */
  onFinished?: (clientId: string) => void;
  /** Shown above the button while there is no run in progress, e.g. the pending uploads. */
  idleNotice?: React.ReactNode;
};

type StatusContent = { variant: StatusHexagonVariant; label: string; help?: string };

function statusContent(kind: RunViewKind): StatusContent {
  switch (kind) {
    case 'checking':
    case 'ready':
      return { variant: 'idle', label: t('run.ready') };
    case 'searching':
      return { variant: 'searching', label: t('run.searching') };
    case 'recording':
      return { variant: 'recording', label: t('run.recording') };
    case 'paused':
    case 'recovered':
      return { variant: 'paused', label: t('run.paused') };
    case 'autoPaused':
      return {
        variant: 'autoPaused',
        label: t('run.autoPaused.title'),
        help: t('run.autoPaused.help'),
      };
    case 'noPermission':
      return {
        variant: 'locationOff',
        label: t('run.noPermission.title'),
        help: t('run.noPermission.help'),
      };
    case 'servicesDisabled':
      // P-08's own texts: the base map's notice (`map.locationBanner`) is tapped, this one is not.
      return {
        variant: 'locationOff',
        label: t('run.servicesDisabled.title'),
        help: t('run.servicesDisabled.help'),
      };
  }
}

/**
 * P-08 Grabar (CTZ-33, P-08 v3.1 approved by Diana in #247, D-88). Shows the stored run and sends
 * the runner's actions; the tracker logic lives in `recordingSession.ts` and `recordingActions.ts`.
 * One accent per screen: the hexagon while searching or recording, the main button otherwise.
 */
export function RecordScreen({
  userId,
  autoPause,
  dependencies,
  onOpenPermissions,
  onFinished,
  idleNotice,
}: RecordScreenProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const screen = useRecordingScreen({ userId, autoPause, dependencies, onFinished });
  const { kind } = screen.view;
  const { distanceM, movingTimeS, avgPaceSPerKm } = screen.view.metrics;

  const status = statusContent(kind);
  const distance = formatRunDistance(distanceM);
  const clock = formatRunClock(movingTimeS);
  const pace = formatRunPace(avgPaceSPerKm);
  const summary = { distance: formatDistanceKm(distanceM), time: clock };

  return (
    <View style={styles.screen} testID="record-screen">
      <StatusHexagon
        variant={status.variant}
        label={status.label}
        help={status.help}
        testID="record-status"
      />

      <View
        style={styles.distance}
        accessible
        accessibilityLabel={`${t('run.distance')}: ${distance} ${RUN_DISTANCE_UNIT}`}
      >
        <Text style={styles.metricLabel}>{t('run.distance')}</Text>
        <View style={styles.valueRow}>
          <Text style={styles.distanceValue} testID="record-distance">
            {distance}
          </Text>
          <Text style={styles.unit}>{RUN_DISTANCE_UNIT}</Text>
        </View>
      </View>

      <Card style={styles.metricsCard}>
        <View style={styles.metricsRow}>
          <View style={styles.metric} accessible accessibilityLabel={`${t('run.time')}: ${clock}`}>
            <Text style={styles.metricLabel}>{t('run.time')}</Text>
            <Text style={styles.metricValue} testID="record-time">
              {clock}
            </Text>
          </View>
          <View
            style={[styles.metric, styles.metricDivider]}
            accessible
            accessibilityLabel={`${t('run.pace')}: ${pace} ${RUN_PACE_UNIT}`}
          >
            <Text style={styles.metricLabel}>{t('run.pace')}</Text>
            <View style={styles.valueRow}>
              <Text style={styles.metricValue} testID="record-pace">
                {pace}
              </Text>
              <Text style={styles.unit}>{RUN_PACE_UNIT}</Text>
            </View>
          </View>
        </View>
      </Card>

      {/* Reserved for the map and route (CTZ-21, D-84): empty and hidden from screen readers. */}
      <View
        style={styles.mapSlot}
        testID="record-map-slot"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />

      {kind === 'recovered' ? (
        <Card elevation="raised" testID="record-recovered">
          <Text style={styles.noticeTitle}>{t('run.recovered.title')}</Text>
          <Text style={styles.noticeBody}>{t('run.recovered.body', summary)}</Text>
        </Card>
      ) : null}

      {screen.view.clientId === null ? idleNotice : null}

      {kind === 'ready' && screen.isNotificationPermissionMissing ? (
        <Pressable
          onPress={onOpenPermissions}
          accessibilityRole="button"
          accessibilityLabel={`${t('run.notifications.title')}. ${t('run.notifications.help')}`}
          accessibilityHint={t('run.notifications.hint')}
          style={styles.notificationsRow}
          testID="record-notifications"
        >
          <Ionicons name="notifications-outline" size={icon.size} color={colors.text.primary} />
          <View style={styles.notificationsText}>
            <Text style={styles.notificationsTitle}>{t('run.notifications.title')}</Text>
            <Text style={styles.notificationsHelp}>{t('run.notifications.help')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={icon.size} color={colors.text.secondary} />
        </Pressable>
      ) : null}

      <View style={styles.actions}>{renderActions()}</View>

      <ConfirmDialog
        visible={screen.isConfirmingFinish}
        title={t('run.finish.confirm.title')}
        body={t('run.finish.confirm.body', summary)}
        confirmLabel={t('run.finish.confirm.ok')}
        cancelLabel={t('run.finish.confirm.cancel')}
        onConfirm={screen.confirmFinish}
        onCancel={screen.cancelFinish}
        confirming={screen.busy}
        testID="record-finish-dialog"
      />
    </View>
  );

  function renderActions(): React.ReactNode {
    switch (kind) {
      case 'checking':
      case 'ready':
        return (
          <Button
            label={t('run.start')}
            onPress={screen.start}
            loading={screen.busy}
            disabled={kind === 'checking' || screen.storeUnavailable}
            fullWidth
            style={styles.button}
            testID="record-start"
          />
        );
      case 'noPermission':
        return (
          <Button
            label={t('run.noPermission.action')}
            onPress={onOpenPermissions}
            fullWidth
            style={styles.button}
            testID="record-permission"
          />
        );
      case 'servicesDisabled':
        return (
          <Button
            label={t('map.locationBanner.action')}
            onPress={onOpenPermissions}
            fullWidth
            style={styles.button}
            testID="record-permission"
          />
        );
      case 'searching':
      case 'recording':
        return (
          <>
            <Button
              key={`pause-${kind}`}
              label={t('run.pause')}
              onPress={screen.pause}
              variant="secondary"
              disabled={screen.busy}
              style={[styles.button, styles.half]}
              testID="record-pause"
            />
            {finishButton()}
          </>
        );
      case 'paused':
      case 'autoPaused':
      case 'recovered':
        return (
          <>
            <Button
              key={`resume-${kind}`}
              label={t('run.resume')}
              onPress={screen.resume}
              loading={screen.busy}
              style={[styles.button, styles.half]}
              testID="record-resume"
            />
            {finishButton()}
          </>
        );
    }
  }

  /**
   * «Terminar», next to «Pausar» or «Reanudar». The keys of the row's buttons change with the
   * state, so React mounts them again instead of reusing the ones of the previous state (#247).
   */
  function finishButton(): React.ReactNode {
    return (
      <Button
        key={`finish-${kind}`}
        label={t('run.finish.action')}
        onPress={screen.requestFinish}
        variant="secondary"
        disabled={screen.busy}
        style={[styles.button, styles.half]}
        testID="record-finish"
      />
    );
  }
}

/** The design's 56 px buttons with radius 14 (as in P-13 and P-23), from existing tokens. */
const ACTION_HEIGHT = layout.minTouchTargetSize + spacing.md;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background.primary,
      padding: spacing.lg,
      gap: spacing.lg,
    },
    distance: { gap: spacing.xs },
    valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
    distanceValue: {
      ...typography.scale.heroNumber,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    unit: { ...typography.scale.label, color: colors.text.secondary },
    metricsCard: { paddingVertical: spacing.md },
    metricsRow: { flexDirection: 'row' },
    metric: { flex: 1, gap: spacing.xs },
    metricDivider: {
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: colors.border.subtle,
      paddingLeft: spacing.lg,
    },
    metricLabel: { ...typography.scale.label, color: colors.text.secondary },
    metricValue: {
      ...typography.scale.titleLg,
      ...typography.tabularNumbers,
      color: colors.text.primary,
    },
    mapSlot: {
      flex: 1,
      backgroundColor: colors.background.surface,
      borderColor: colors.border.subtle,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: radius.card,
    },
    noticeTitle: { ...typography.scale.titleMd, color: colors.text.primary },
    noticeBody: { ...typography.scale.body, color: colors.text.secondary },
    notificationsRow: {
      minHeight: layout.minTouchTargetSize,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    notificationsText: { flex: 1 },
    notificationsTitle: { ...typography.scale.label, color: colors.text.primary },
    notificationsHelp: { ...typography.scale.caption, color: colors.text.secondary },
    actions: { flexDirection: 'row', gap: spacing.md },
    button: { minHeight: ACTION_HEIGHT, borderRadius: radius.card },
    half: { flex: 1 },
  });
}
