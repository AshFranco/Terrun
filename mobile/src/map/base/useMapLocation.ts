import type { LngLat } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import {
  CHECKING_PERMISSION_SNAPSHOT,
  readLocationPermissionsSnapshot,
  type LocationPermissionSnapshot,
} from '@/onboarding';

import { isValidCoordinate } from './mapConfig';

export type MapLocationState = {
  permissionSnapshot: LocationPermissionSnapshot;
  userCoordinate: LngLat | null;
  isLocating: boolean;
  locationError: boolean;
  clearLocationError: () => void;
  resolveCurrentCoordinate: () => Promise<LngLat | null>;
};

function toLngLat(position: Location.LocationObject | null): LngLat | null {
  if (!position) {
    return null;
  }

  const { longitude, latitude } = position.coords;
  return isValidCoordinate(longitude, latitude) ? [longitude, latitude] : null;
}

/**
 * Passive location hook for `P-07` (`CTZ-21`, `D-53`): reads permission state and device
 * coordinates when foreground location is already granted, and NEVER invokes
 * `requestForegroundPermissionsAsync` directly (permission prompts live exclusively in `P-06`).
 */
export function useMapLocation(refreshTrigger = 0, enabled = true): MapLocationState {
  const [permissionSnapshot, setPermissionSnapshot] = useState<LocationPermissionSnapshot>(
    CHECKING_PERMISSION_SNAPSHOT,
  );
  const [userCoordinate, setUserCoordinate] = useState<LngLat | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);

  const mountedRef = useRef(true);
  const locatingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const readDeviceCoordinate = useCallback(async (): Promise<LngLat | null> => {
    let resolved: LngLat | null = null;

    try {
      const lastKnown = await Location.getLastKnownPositionAsync();
      const cachedCoord = toLngLat(lastKnown);
      if (cachedCoord) {
        resolved = cachedCoord;
        if (mountedRef.current) {
          setUserCoordinate(cachedCoord);
        }
      }
    } catch {
      // Ignore cached-fix lookup errors and try a live balanced fix below.
    }

    try {
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const freshCoord = toLngLat(current);
      if (freshCoord) {
        resolved = freshCoord;
        if (mountedRef.current) {
          setUserCoordinate(freshCoord);
        }
      }
    } catch {
      // Keep cachedCoord if available; otherwise resolved stays null.
    }

    return resolved;
  }, []);

  const refreshPermissionAndPosition = useCallback(async () => {
    const snapshot = await readLocationPermissionsSnapshot();
    if (!mountedRef.current) {
      return;
    }

    setPermissionSnapshot(snapshot);

    if (snapshot.level !== 'granted') {
      setUserCoordinate(null);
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
      if (nextState === 'active') {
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

  return {
    permissionSnapshot,
    userCoordinate,
    isLocating,
    locationError,
    clearLocationError,
    resolveCurrentCoordinate,
  };
}
