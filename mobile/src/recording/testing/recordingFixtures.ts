import type { LocationPermissionSnapshot } from '@/onboarding/locationPermissions';

import { AUTO_PAUSE_FALLBACK } from '../autoPauseFallback';
import type { RecordingLocationService } from '../recordingActions';
import type { AutoPauseSettings, LocationFix } from '../recordingSession';

/** Shared fixtures for the P-08 tests (CTZ-33). */
export const T0 = Date.UTC(2026, 11, 26, 6, 0, 0);
export const at = (seconds: number): number => T0 + seconds * 1000;
export const runnerId = 'a7c0e5b2-0000-4000-8000-0000000000a1';
export const autoPause: AutoPauseSettings = { isEnabled: true, ...AUTO_PAUSE_FALLBACK };

/** A fix `northSteps` × ~11 m north of the start, at 3 m/s. */
export function fixAt(seconds: number, northSteps: number, speedMps = 3): LocationFix {
  return {
    recordedAt: at(seconds),
    lat: 18.4861 + northSteps * 0.0001,
    lon: -69.9312,
    altitudeM: 20,
    accuracyM: 5,
    speedMps,
  };
}

export function permission(
  level: LocationPermissionSnapshot['level'],
  canAskAgain = true,
): LocationPermissionSnapshot {
  return {
    level,
    foregroundGranted: level === 'granted',
    canAskAgain,
    servicesEnabled: level !== 'services_disabled',
  };
}

export type FakeLocationService = RecordingLocationService & {
  running: boolean;
  failNextStart: boolean;
  starts: number;
  stops: number;
};

export function createFakeLocationService(running = false): FakeLocationService {
  const service: FakeLocationService = {
    running,
    failNextStart: false,
    starts: 0,
    stops: 0,
    async start() {
      if (service.failNextStart) {
        service.failNextStart = false;
        throw new Error('location updates could not start');
      }
      service.starts += 1;
      service.running = true;
    },
    async stop() {
      service.stops += 1;
      service.running = false;
    },
    async isRunning() {
      return service.running;
    },
  };
  return service;
}
