// TEMPORARY CTZ-33 check screen. NOT FOR COMMIT: keep it untracked and delete it after the test.
// Opens with terrun://dev-recording-check (needs a signed-in session: the auth gate redirects).
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { readTaskErrors, saveTaskError } from '@/recording/probe/probeStorage';
import { resolveAutoPauseSettings } from '@/recording/autoPauseSettings';
import {
  createRecordingSession,
  finishRecording,
  startRecording,
} from '@/recording/recordingSession';
import {
  buildRecordingLocationOptions,
  RECORDING_TASK,
  registerRecordingTask,
  type RecordingTaskOutcome,
} from '@/recording/recordingTask';
import { sessionStore } from '@/state';
import { openExpoSqliteDriver } from '@/storage/expoSqliteDriver';
import { RecordingStoreError, type RecordingStore } from '@/storage/recordingStore';
import { createSqliteRecordingStore } from '@/storage/sqliteRecordingStore';
import { spacing, useTheme } from '@/theme';

const PREFIX = '[recording-check]';

function describeOutcome(outcome: RecordingTaskOutcome): string | null {
  switch (outcome.kind) {
    case 'task_error':
      return `task_error: ${outcome.message}`;
    case 'store_unavailable':
      return `store_unavailable: ${String(outcome.error)}`;
    case 'no_unfinished_run':
      return 'no_unfinished_run';
    case 'batch':
      return outcome.result.kind === 'processed'
        ? null
        : `batch ${outcome.result.kind}: ${'error' in outcome.result ? String(outcome.result.error) : ''}`;
  }
}

// Redefines the task with an outcome recorder. Only effective while this screen's module is loaded
// in the running JS runtime; a headless relaunch uses the committed entry (outcomes ignored).
registerRecordingTask({
  openStore: () => createSqliteRecordingStore(openExpoSqliteDriver()),
  onOutcome: (outcome) => {
    const text = describeOutcome(outcome);
    if (text) {
      try {
        saveTaskError(`${PREFIX} ${text}`);
      } catch {
        // A failed report must not break the task.
      }
    }
  },
});

let screenStore: RecordingStore | null = null;
function store(): RecordingStore {
  screenStore ??= createSqliteRecordingStore(openExpoSqliteDriver());
  return screenStore;
}

function devUuid(): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

type Snapshot = {
  clientId: string | null;
  state: string;
  version: number | null;
  points: number;
  lastPoint: string;
  taskRunning: boolean;
  errors: string[];
  readError: string | null;
};

function userId(): string {
  return sessionStore.getState().user?.id ?? 'dev-check-user';
}

function read(taskRunning: boolean): Snapshot {
  const errors = readTaskErrors()
    .filter((error) => error.message.startsWith(PREFIX))
    .slice(-5)
    .map((error) => `${new Date(error.at).toLocaleTimeString()} ${error.message}`);
  try {
    const run = store().findUnfinished(userId());
    if (!run) {
      return {
        clientId: null,
        state: 'sin carrera',
        version: null,
        points: 0,
        lastPoint: '—',
        taskRunning,
        errors,
        readError: null,
      };
    }
    const points = store().listPoints(run.clientId);
    const last = points[points.length - 1];
    return {
      clientId: run.clientId,
      state: `${run.session.state}${run.session.pauseReason ? ` (${run.session.pauseReason})` : ''}`,
      version: run.version,
      points: points.length,
      lastPoint: last
        ? `#${last.seq} seg ${last.segment} · ${new Date(last.recordedAt).toLocaleTimeString()} · ±${last.accuracyM ?? '?'} m · ${last.speedMps ?? '?'} m/s`
        : '—',
      taskRunning,
      errors,
      readError: null,
    };
  } catch (error) {
    return {
      clientId: null,
      state: '?',
      version: null,
      points: 0,
      lastPoint: '—',
      taskRunning,
      errors,
      readError: String(error),
    };
  }
}

export default function DevRecordingCheck(): React.JSX.Element {
  const { colors } = useTheme();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [message, setMessage] = useState<string>('');

  const refresh = useCallback(async () => {
    const taskRunning = await Location.hasStartedLocationUpdatesAsync(RECORDING_TASK).catch(
      () => false,
    );
    setSnapshot(read(taskRunning));
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 1000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function start(): Promise<void> {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setMessage('Permiso de ubicación denegado');
        return;
      }
      if (store().findUnfinished(userId())) {
        setMessage('Ya hay una carrera sin terminar: toca Parar primero');
        return;
      }
      const now = Date.now();
      store().create(
        devUuid(),
        userId(),
        startRecording(createRecordingSession(), now),
        resolveAutoPauseSettings(undefined, true),
        now,
      );
      await Location.startLocationUpdatesAsync(RECORDING_TASK, buildRecordingLocationOptions());
      setMessage(`Empezada a las ${new Date(now).toLocaleTimeString()} (usuario ${userId()})`);
    } catch (error) {
      setMessage(`Error al empezar: ${String(error)}`);
    }
    await refresh();
  }

  async function stop(): Promise<void> {
    try {
      if (await Location.hasStartedLocationUpdatesAsync(RECORDING_TASK)) {
        await Location.stopLocationUpdatesAsync(RECORDING_TASK);
      }
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const run = store().findUnfinished(userId());
        if (!run) {
          setMessage('No había carrera sin terminar');
          break;
        }
        try {
          store().saveSession(
            run.clientId,
            finishRecording(run.session, Date.now()),
            run.version,
            Date.now(),
          );
          setMessage(`Terminada a las ${new Date().toLocaleTimeString()}`);
          break;
        } catch (error) {
          if (!(error instanceof RecordingStoreError && error.code === 'stale') || attempt === 1) {
            throw error;
          }
        }
      }
    } catch (error) {
      setMessage(`Error al parar: ${String(error)}`);
    }
    await refresh();
  }

  const text = { color: colors.text.primary, fontSize: 16 };
  const button = [styles.button, { backgroundColor: colors.background.elevated }];
  return (
    <ScrollView
      style={{ backgroundColor: colors.background.primary }}
      contentContainerStyle={styles.content}
    >
      <Text style={[text, styles.title]}>Comprobación de la tarea de GPS (temporal)</Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" style={button} onPress={() => void start()}>
          <Text style={text}>Empezar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={button} onPress={() => void stop()}>
          <Text style={text}>Parar</Text>
        </Pressable>
      </View>
      <Text style={text}>{message}</Text>
      {snapshot && (
        <View style={styles.block}>
          <Text style={text}>Tarea activa: {snapshot.taskRunning ? 'sí' : 'no'}</Text>
          <Text style={text}>Estado: {snapshot.state}</Text>
          <Text style={text}>Versión: {snapshot.version ?? '—'}</Text>
          <Text style={text}>Puntos: {snapshot.points}</Text>
          <Text style={text}>Último punto: {snapshot.lastPoint}</Text>
          <Text style={text}>clientId: {snapshot.clientId ?? '—'}</Text>
          {snapshot.readError && <Text style={text}>Error al leer: {snapshot.readError}</Text>}
          <Text style={text}>Errores de la tarea (últimos 5):</Text>
          {snapshot.errors.length === 0 ? (
            <Text style={text}>ninguno</Text>
          ) : (
            snapshot.errors.map((line) => (
              <Text key={line} style={text}>
                {line}
              </Text>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 18 },
  row: { flexDirection: 'row', gap: spacing.md },
  button: {
    minHeight: 48,
    minWidth: 120,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    padding: spacing.md,
  },
  block: { gap: spacing.xs },
});
