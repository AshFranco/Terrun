import type { LngLat } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import {
  CHECKING_PERMISSION_SNAPSHOT,
  enableDeviceLocationServices,
  readLocationPermissionsSnapshot,
  type EnableDeviceLocationResult,
  type LocationPermissionSnapshot,
} from '@/onboarding';

import {
  BALANCED_POSITION_TIMEOUT_MS,
  CURRENT_POSITION_TIMEOUT_MS,
  LAST_KNOWN_LOCATION_MAX_AGE_MS,
  isValidCoordinate,
} from './mapConfig';

export type CoordinateSource = 'cached' | 'fresh';

export type MapLocationState = {
  permissionSnapshot: LocationPermissionSnapshot;
  userCoordinate: LngLat | null;
  coordinateSource: CoordinateSource | null;
  isLocating: boolean;
  isEnablingServices: boolean;
  locationError: boolean;
  clearLocationError: () => void;
  resolveCurrentCoordinate: () => Promise<LngLat | null>;
  promptEnableDeviceLocation: () => Promise<{
    result: EnableDeviceLocationResult;
    coordinate: LngLat | null;
  }>;
};

function toLngLat(position: Location.LocationObject | null): LngLat | null {
  if (!position) {
    return null;
  }

  const { longitude, latitude } = position.coords;
  return isValidCoordinate(longitude, latitude) ? [longitude, latitude] : null;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Location request timed out'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * Passive location hook for `P-07` (`CTZ-21`, `D-53`): reads permission state and device
 * coordinates when foreground location is already granted, and NEVER invokes
 * `requestForegroundPermissionsAsync` directly (permission prompts live exclusively in `P-06`).
 */
export function useMapLocation(
  refreshTrigger = 0,
  enabled = true,
  currentPositionTimeoutMs = CURRENT_POSITION_TIMEOUT_MS,
): MapLocationState {
  const [permissionSnapshot, setPermissionSnapshot] = useState<LocationPermissionSnapshot>(
    CHECKING_PERMISSION_SNAPSHOT,
  );
  const [userCoordinate, setUserCoordinate] = useState<LngLat | null>(null);
  const [coordinateSource, setCoordinateSource] = useState<CoordinateSource | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isEnablingServices, setIsEnablingServices] = useState(false);
  const [locationError, setLocationError] = useState(false);

  const mountedRef = useRef(true);
  const locatingRef = useRef(false);
  const readingRef = useRef(false);
  const enablingServicesRef = useRef(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const readDeviceCoordinate = useCallback(async (): Promise<LngLat | null> => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    let cachedCoord: LngLat | null = null;

    readingRef.current = true;
    try {
      try {
        const lastKnown = await Location.getLastKnownPositionAsync({
          maxAge: LAST_KNOWN_LOCATION_MAX_AGE_MS,
        });
        cachedCoord = toLngLat(lastKnown);
        if (cachedCoord && mountedRef.current && requestIdRef.current === requestId) {
          setUserCoordinate(cachedCoord);
          setCoordinateSource('cached');
        }
      } catch {
        // Ignore cached-fix lookup errors and try a live balanced fix below.
      }

      // `mayShowUserSettingsDialog: false` (DEF-002): never open Android's Google Location
      // Accuracy modal, which forces data-sharing consent and triggers an AppState focus loop
      // when dismissed.
      // Try `Accuracy.Balanced` first for low-power speed; if Google Location Accuracy is off on
      // Android, `Balanced` never wakes the hardware GPS receiver (DEF-004), so fall back to
      // `Accuracy.High` with `mayShowUserSettingsDialog: false`.
      const attempts: readonly { accuracy: Location.LocationAccuracy; timeoutMs: number }[] = [
        {
          accuracy: Location.Accuracy.Balanced,
          timeoutMs: Math.min(currentPositionTimeoutMs, BALANCED_POSITION_TIMEOUT_MS),
        },
        {
          accuracy: Location.Accuracy.High,
          timeoutMs: currentPositionTimeoutMs,
        },
      ];

      for (const attempt of attempts) {
        if (!mountedRef.current || requestIdRef.current !== requestId) {
          return null;
        }
        try {
          const current = await withTimeout(
            Location.getCurrentPositionAsync({
              accuracy: attempt.accuracy,
              mayShowUserSettingsDialog: false,
            }),
            attempt.timeoutMs,
          );
          const freshCoord = toLngLat(current);
          if (freshCoord) {
            if (mountedRef.current && requestIdRef.current === requestId) {
              setUserCoordinate(freshCoord);
              setCoordinateSource('fresh');
            }
            return freshCoord;
          }
        } catch {
          // Try next accuracy level or fall back to recent cached fix if present.
        }
      }

      return cachedCoord;
    } finally {
      if (requestIdRef.current === requestId) {
        readingRef.current = false;
      }
    }
  }, [currentPositionTimeoutMs]);

  const refreshPermissionAndPosition = useCallback(async () => {
    const snapshot = await readLocationPermissionsSnapshot();
    if (!mountedRef.current) {
      return;
    }

    setPermissionSnapshot(snapshot);

    if (snapshot.level !== 'granted') {
      setUserCoordinate(null);
      setCoordinateSource(null);
      return;
    }

    const coord = await readDeviceCoordinate();
    if (mountedRef.current && coord) {
      setLocationError(false);
    }
  }, [readDeviceCoordinate]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    void refreshPermissionAndPosition();
  }, [enabled, refreshPermissionAndPosition, refreshTrigger]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active' && !readingRef.current && !enablingServicesRef.current) {
        void refreshPermissionAndPosition();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [enabled, refreshPermissionAndPosition]);

  const clearLocationError = useCallback(() => {
    setLocationError(false);
  }, []);

  const resolveCurrentCoordinate = useCallback(async (): Promise<LngLat | null> => {
    if (locatingRef.current) {
      return userCoordinate;
    }

    locatingRef.current = true;
    setIsLocating(true);
    setLocationError(false);

    try {
      const snapshot = await readLocationPermissionsSnapshot();
      if (!mountedRef.current) {
        return null;
      }

      setPermissionSnapshot(snapshot);
      if (snapshot.level !== 'granted') {
        setUserCoordinate(null);
        setCoordinateSource(null);
        return null;
      }

      const coord = await readDeviceCoordinate();
      if (mountedRef.current && !coord) {
        setLocationError(true);
      }
      return coord;
    } finally {
      locatingRef.current = false;
      if (mountedRef.current) {
        setIsLocating(false);
      }
    }
  }, [readDeviceCoordinate, userCoordinate]);

  const promptEnableDeviceLocation = useCallback(async (): Promise<{
    result: EnableDeviceLocationResult;
    coordinate: LngLat | null;
  }> => {
    if (enablingServicesRef.current) {
      return { result: 'dismissed', coordinate: userCoordinate };
    }

    enablingServicesRef.current = true;
    setIsEnablingServices(true);
    setLocationError(false);

    try {
      const result = await enableDeviceLocationServices();
      if (!mountedRef.current) {
        return { result, coordinate: null };
      }

      const snapshot = await readLocationPermissionsSnapshot();
      if (!mountedRef.current) {
        return { result, coordinate: null };
      }

      setPermissionSnapshot(snapshot);

      if (snapshot.level === 'granted') {
        const coordinate = await readDeviceCoordinate();
        if (mountedRef.current && !coordinate) {
          setLocationError(true);
        }
        return { result: 'enabled', coordinate };
      }

      return { result, coordinate: null };
    } finally {
      enablingServicesRef.current = false;
      if (mountedRef.current) {
        setIsEnablingServices(false);
      }
    }
  }, [readDeviceCoordinate, userCoordinate]);

  return {
    permissionSnapshot,
    userCoordinate,
    coordinateSource,
    isLocating,
    isEnablingServices,
    locationError,
    clearLocationError,
    resolveCurrentCoordinate,
    promptEnableDeviceLocation,
  };
}
