import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import type { ProbePoint } from './probeAnalysis';
import {
  clearProbe,
  readSession,
  saveBatch,
  saveTaskError,
  writeSession,
  type ProbeDevice,
} from './probeStorage';

/**
 * Background location task for the GPS probe (CTZ-20, D-53).
 * The task must be defined in the global scope of the bundle so it exists whenever the JS runtime
 * starts, including when Android relaunches it in the background without mounting any screen.
 * That is why `mobile/index.ts` imports this module before `expo-router/entry`.
 */
export const GPS_PROBE_TASK = 'terrun-gps-probe';

/**
 * GPS request from LLD §5.1: best accuracy, every 2 s or 5 m. On Android both limits apply, so a
 * runner standing still gets no points: the report measures gaps, not "expected points".
 */
const LOCATION_OPTIONS = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 2000,
  distanceInterval: 5,
  pausesUpdatesAutomatically: false,
  activityType: Location.ActivityType.Fitness,
  showsBackgroundLocationIndicator: true,
} as const;

type LocationTaskData = { locations: Location.LocationObject[] };

export function toProbePoint(location: Location.LocationObject): ProbePoint {
  return {
    timestamp: location.timestamp,
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    altitudeM: location.coords.altitude ?? null,
    accuracyM: location.coords.accuracy ?? null,
    speedMps: location.coords.speed ?? null,
  };
}

TaskManager.defineTask<LocationTaskData>(GPS_PROBE_TASK, async ({ data, error }) => {
  if (error) {
    saveTaskError(error.message);
    return;
  }
  if (data?.locations) {
    saveBatch(data.locations.map(toProbePoint));
  }
});

export type ProbeNotification = { title: string; body: string };

export type StartProbeResult = { started: true } | { started: false; reason: StartProbeFailure };

export type StartProbeFailure = 'permissionDenied' | 'locationServicesOff' | 'startFailed';

function currentDevice(): ProbeDevice {
  if (Platform.OS === 'android') {
    const constants = Platform.constants;
    return {
      platform: 'android',
      osVersion: `${constants.Release} (API ${constants.Version})`,
      brand: constants.Brand,
      model: constants.Model,
    };
  }
  return { platform: Platform.OS, osVersion: String(Platform.Version), brand: null, model: null };
}

async function readBatteryLevel(): Promise<number | null> {
  try {
    const level = await Battery.getBatteryLevelAsync();
    return level >= 0 ? level : null;
  } catch {
    return null;
  }
}

async function readBatteryOptimization(): Promise<boolean | null> {
  if (Platform.OS !== 'android') {
    return null;
  }
  try {
    return await Battery.isBatteryOptimizationEnabledAsync();
  } catch {
    return null;
  }
}

export async function isProbeRunning(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(GPS_PROBE_TASK);
}

/** Must be called with the app in the foreground: Android only starts the service from there. */
export async function startProbe(notification: ProbeNotification): Promise<StartProbeResult> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== Location.PermissionStatus.GRANTED) {
    return { started: false, reason: 'permissionDenied' };
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    return { started: false, reason: 'locationServicesOff' };
  }

  clearProbe();
  writeSession({
    startedAt: Date.now(),
    endedAt: null,
    batteryStart: await readBatteryLevel(),
    batteryEnd: null,
    batteryOptimizationEnabled: await readBatteryOptimization(),
    device: currentDevice(),
    serviceAliveAtStop: null,
    exportedAt: null,
  });

  try {
    await Location.startLocationUpdatesAsync(GPS_PROBE_TASK, {
      ...LOCATION_OPTIONS,
      foregroundService: {
        notificationTitle: notification.title,
        notificationBody: notification.body,
        killServiceOnDestroy: false,
      },
    });
    return { started: true };
  } catch (startError) {
    saveTaskError(startError instanceof Error ? startError.message : String(startError));
    return { started: false, reason: 'startFailed' };
  }
}

/**
 * Closes the run. Also works when Android already stopped the service: the session is closed
 * with `serviceAliveAtStop: false` so the interrupted run can still be exported.
 */
export async function stopProbe(): Promise<void> {
  const serviceAlive = await isProbeRunning();
  if (serviceAlive) {
    await Location.stopLocationUpdatesAsync(GPS_PROBE_TASK);
  }
  const session = readSession();
  if (session && session.endedAt === null) {
    writeSession({
      ...session,
      endedAt: Date.now(),
      batteryEnd: await readBatteryLevel(),
      serviceAliveAtStop: serviceAlive,
    });
  }
}
