import Constants from 'expo-constants';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { t, type TranslationKey } from '@/i18n';
import { spacing, typography, uppercaseTracking, useTheme, type ColorPalette } from '@/theme';

import { analyzeProbe, type ProbePoint, type ProbeSummary } from './probeAnalysis';
import { RECENT_POINTS_SHOWN, SCREEN_REFRESH_MS } from './probeConfig';
import { formatBatteryPercent, formatClockTime, formatDecimal } from './probeFormat';
import {
  buildReport,
  readPoints,
  readSession,
  readTaskErrors,
  writeExportFile,
  type ProbeSession,
} from './probeStorage';
import { isProbeRunning, startProbe, stopProbe, type StartProbeFailure } from './probeTask';

type ProbeState = {
  running: boolean;
  session: ProbeSession | null;
  summary: ProbeSummary | null;
  recentPoints: ProbePoint[];
  taskErrorCount: number;
};

const EMPTY_STATE: ProbeState = {
  running: false,
  session: null,
  summary: null,
  recentPoints: [],
  taskErrorCount: 0,
};

const FAILURE_MESSAGES: Record<StartProbeFailure | 'shareUnavailable', TranslationKey> = {
  permissionDenied: 'gpsProbe.errors.permissionDenied',
  locationServicesOff: 'gpsProbe.errors.locationServicesOff',
  startFailed: 'gpsProbe.errors.startFailed',
  shareUnavailable: 'gpsProbe.errors.shareUnavailable',
};

async function loadProbeState(): Promise<ProbeState> {
  const running = await isProbeRunning();
  const session = readSession();
  if (!session) {
    return { ...EMPTY_STATE, running };
  }
  const { points } = readPoints();
  const endedAt = session.endedAt ?? Date.now();
  const sorted = [...points].sort((a, b) => b.timestamp - a.timestamp);
  return {
    running,
    session,
    summary: analyzeProbe(points, { startedAt: session.startedAt, endedAt }),
    recentPoints: sorted.slice(0, RECENT_POINTS_SHOWN),
    taskErrorCount: readTaskErrors().length,
  };
}

function yesNo(value: boolean | null): string {
  if (value === null) {
    return t('gpsProbe.values.unknown');
  }
  return t(value ? 'gpsProbe.values.yes' : 'gpsProbe.values.no');
}

/**
 * Temporary diagnostic screen for CTZ-20: start and stop the background GPS, watch the points
 * arrive and export the run for the report in `docs/qa/`. The CTZ-33 tracker replaces it.
 */
export function GpsProbeScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [state, setState] = useState<ProbeState>(EMPTY_STATE);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);

  const refresh = useCallback(async () => {
    setState(await loadProbeState());
  }, []);

  // Re-read the stored points while the screen is in front; never while the phone is locked.
  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setInterval> | null = setInterval(
      () => void refresh(),
      SCREEN_REFRESH_MS,
    );
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void refresh();
        timer ??= setInterval(() => void refresh(), SCREEN_REFRESH_MS);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      subscription.remove();
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [refresh]);

  const handleStart = async (): Promise<void> => {
    setBusy(true);
    setErrorKey(null);
    const result = await startProbe({
      title: t('gpsProbe.notification.title'),
      body: t('gpsProbe.notification.body'),
    });
    if (!result.started) {
      setErrorKey(FAILURE_MESSAGES[result.reason]);
    }
    await refresh();
    setBusy(false);
  };

  const handleStop = async (): Promise<void> => {
    setBusy(true);
    await stopProbe();
    await refresh();
    setBusy(false);
  };

  const handleExport = async (): Promise<void> => {
    const session = readSession();
    if (!session) {
      return;
    }
    if (!(await Sharing.isAvailableAsync())) {
      setErrorKey(FAILURE_MESSAGES.shareUnavailable);
      return;
    }
    const { points, unreadable } = readPoints();
    const report = buildReport(
      session,
      points,
      unreadable,
      readTaskErrors(),
      Constants.executionEnvironment ?? null,
    );
    await Sharing.shareAsync(writeExportFile(report), {
      mimeType: 'application/json',
      dialogTitle: t('gpsProbe.actions.export'),
    });
  };

  const { session, summary } = state;
  const canExport = session !== null && session.endedAt !== null && !state.running;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        {t('gpsProbe.title')}
      </Text>
      <Text style={styles.body}>{t('gpsProbe.intro')}</Text>

      <Text style={styles.status} accessibilityLiveRegion="polite">
        {t(state.running ? 'gpsProbe.status.recording' : 'gpsProbe.status.idle')}
      </Text>

      <View style={styles.actions}>
        {state.running ? (
          <Button
            label={t('gpsProbe.actions.stop')}
            onPress={handleStop}
            loading={busy}
            fullWidth
          />
        ) : (
          <Button
            label={t('gpsProbe.actions.start')}
            onPress={handleStart}
            loading={busy}
            fullWidth
          />
        )}
        <Button
          label={t('gpsProbe.actions.export')}
          accessibilityLabel={t('gpsProbe.accessibility.export')}
          onPress={handleExport}
          variant="secondary"
          disabled={!canExport}
          fullWidth
        />
        <Button label={t('gpsProbe.actions.refresh')} onPress={refresh} variant="ghost" />
      </View>

      {errorKey ? (
        <Card>
          <Text style={styles.error} accessibilityRole="alert">
            {t(errorKey)}
          </Text>
        </Card>
      ) : null}

      {session && summary ? (
        <Card>
          <Text style={styles.metric}>
            {t('gpsProbe.summary.points', { count: summary.pointCount })}
          </Text>
          <Text style={styles.metric}>
            {t('gpsProbe.summary.duration', { minutes: formatDecimal(summary.durationS / 60, 1) })}
          </Text>
          <Text style={styles.metric}>
            {t('gpsProbe.summary.maxGap', { seconds: formatDecimal(summary.maxGapS, 1) })}
          </Text>
          <Text style={styles.metric}>
            {t('gpsProbe.summary.gapsOver', {
              threshold: summary.gapThresholdS,
              count: summary.gapsOverThreshold,
            })}
          </Text>
          <Text style={styles.metric}>
            {t('gpsProbe.summary.distance', { km: formatDecimal(summary.distanceM / 1000, 2) })}
          </Text>
          <Text style={styles.metric}>
            {t('gpsProbe.summary.battery', {
              start: formatBatteryPercent(session.batteryStart) ?? t('gpsProbe.values.unknown'),
              end: formatBatteryPercent(session.batteryEnd) ?? t('gpsProbe.values.unknown'),
            })}
          </Text>
          <Text style={styles.detail}>
            {t('gpsProbe.summary.batteryOptimization', {
              value: yesNo(session.batteryOptimizationEnabled),
            })}
          </Text>
          <Text style={styles.detail}>
            {t('gpsProbe.summary.device', {
              brand: session.device.brand ?? t('gpsProbe.values.unknown'),
              model: session.device.model ?? '',
              os: session.device.osVersion,
            })}
          </Text>
          <Text style={styles.detail}>
            {t('gpsProbe.summary.taskErrors', { count: state.taskErrorCount })}
          </Text>
        </Card>
      ) : null}

      {session ? (
        <Card>
          <Text style={styles.sectionTitle}>{t('gpsProbe.list.title')}</Text>
          {state.recentPoints.length === 0 ? (
            <Text style={styles.detail}>{t('gpsProbe.list.empty')}</Text>
          ) : (
            state.recentPoints.map((point) => (
              <Text key={point.timestamp} style={styles.row}>
                {t('gpsProbe.list.row', {
                  time: formatClockTime(point.timestamp),
                  accuracy:
                    point.accuracyM === null
                      ? t('gpsProbe.values.unknown')
                      : formatDecimal(point.accuracyM, 0),
                })}
              </Text>
            ))
          )}
        </Card>
      ) : null}
    </ScrollView>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background.primary },
    content: { padding: spacing.lg, gap: spacing.lg },
    title: { ...typography.scale.titleLg, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
    status: {
      ...typography.scale.label,
      color: colors.brand.primary,
      letterSpacing: uppercaseTracking(typography.scale.label.fontSize),
      textTransform: 'uppercase',
    },
    actions: { gap: spacing.sm },
    error: { ...typography.scale.body, color: colors.text.primary },
    sectionTitle: { ...typography.scale.titleMd, color: colors.text.primary },
    metric: { ...typography.scale.body, ...typography.tabularNumbers, color: colors.text.primary },
    detail: { ...typography.scale.caption, color: colors.text.secondary },
    row: {
      ...typography.scale.caption,
      ...typography.tabularNumbers,
      color: colors.text.secondary,
    },
  });
}
