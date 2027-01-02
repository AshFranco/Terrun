import type {
  CameraRef,
  LngLat,
  LngLatBounds,
  MapRef,
  PressEvent,
  PressEventWithFeatures,
  ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Icon, Notice } from '@/components';
import { t } from '@/i18n';
import {
  layout,
  motion,
  opacity,
  radius,
  spacing,
  typography,
  useTheme,
  type ColorPalette,
} from '@/theme';

import {
  DEFAULT_CITY_ZOOM,
  DEFAULT_MAP_CENTER,
  MAP_STYLE_LOAD_TIMEOUT_MS,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  USER_LOCATION_ZOOM,
  formatBboxParam,
  isNativeMapLibreAvailable,
  loadMapLibreModule,
  resolveMapStyle,
} from './mapConfig';
import { useMapLocation } from './useMapLocation';

export type MapViewport = {
  center: LngLat;
  zoom: number;
  bearing: number;
  pitch: number;
  bounds: LngLatBounds;
  bboxParam: string;
};

export type BaseMapProps = {
  /** Native MapLibre children (e.g. `<GeoJSONSource>` + `<Layer>` for CTZ-43 and CTZ-95). */
  children?: React.ReactNode;
  /** Title over the map. It gives its place to the notices, so the map keeps its space. */
  title?: string;
  /** Notices of the screen, below the ones of the base map (`<Notice variant="floating">`). */
  notices?: React.ReactNode;
  /** Round buttons to the left of the recenter button (`<MapButton>`). */
  controls?: React.ReactNode;
  /** Whether the Map tab is currently focused; disables native GPS tracking on other tabs. */
  isFocused?: boolean;
  /** Bumped when the screen regains focus so passive GPS permissions refresh after P-06. */
  refreshTrigger?: number;
  /** Optional timeout (ms) for live GPS lookups; defaults to `CURRENT_POSITION_TIMEOUT_MS`. */
  locationTimeoutMs?: number;
  /** Optional watchdog timeout (ms) for initial map style loading (`DEF-003`). */
  styleLoadTimeoutMs?: number;
  /** Emitted whenever the visible map region finishes changing, with pre-formatted `bboxParam`. */
  onViewportChange?: (viewport: MapViewport) => void;
  /**
   * Emitted only when the runner's passive/manual GPS coordinate changes by value (or clears to
   * `null`). `BaseMap` does not run continuous live tracking during a run.
   */
  onUserLocationChange?: (coordinate: LngLat | null) => void;
  /** Emitted when the runner taps on the map canvas. */
  onMapPress?: (lngLat: LngLat) => void;
  /** Optional ref forwarding to MapLibre `<Map>` for feature queries (`CTZ-43`). */
  mapRef?: React.Ref<MapRef>;
  /** Optional ref forwarding to MapLibre `<Camera>` for programmatic framing (`CTZ-43`, `CTZ-95`). */
  cameraRef?: React.Ref<CameraRef>;
  /** Optional override for navigating to `P-06`; defaults to `/onboarding/permissions?from=map`. */
  onOpenLocationPermissions?: () => void;
  /** Emitted whenever the base map style error state toggles (e.g. offline with empty cache). */
  onStyleErrorChange?: (hasError: boolean) => void;
  /** Emitted when the runner taps «Reintentar» on the map style error banner. */
  onRetryStyle?: () => void;
};

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null): void {
  if (!ref) {
    return;
  }

  if (typeof ref === 'function') {
    ref(value);
    return;
  }

  (ref as React.MutableRefObject<T | null>).current = value;
}

/**
 * Base MapLibre map for `P-07` (`CTZ-21`, `RF-19`, `D-87`).
 *
 * - Renders OpenFreeMap vector tiles matching the active dark/light theme with zero API keys.
 * - Centers automatically on the runner's GPS location when permission is granted, or falls back
 *   to Distrito Nacional (Santo Domingo) without blocking exploration.
 * - Never triggers native OS permission prompts directly: routes to `P-06` (`/onboarding/permissions`).
 * - Guards native TurboModule loading so Expo Go displays a clean fallback instead of crashing.
 */
export function BaseMap({
  children,
  title,
  notices,
  controls,
  isFocused = true,
  refreshTrigger = 0,
  locationTimeoutMs,
  styleLoadTimeoutMs = MAP_STYLE_LOAD_TIMEOUT_MS,
  onViewportChange,
  onUserLocationChange,
  onMapPress,
  mapRef,
  cameraRef,
  onOpenLocationPermissions,
  onStyleErrorChange,
  onRetryStyle,
}: BaseMapProps): React.JSX.Element {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, insets.top), [colors, insets.top]);

  const nativeAvailable = isNativeMapLibreAvailable();

  const internalMapRef = useRef<MapRef | null>(null);
  const internalCameraRef = useRef<CameraRef | null>(null);
  const autoCenteredLevelRef = useRef<'none' | 'cached' | 'fresh'>('none');
  const hasUserInteractedRef = useRef(false);
  const hasEmittedInitialViewportRef = useRef(false);
  const lastEmittedLocationRef = useRef<LngLat | null | undefined>(undefined);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleMapRef = useCallback(
    (node: MapRef | null) => {
      internalMapRef.current = node;
      assignRef(mapRef, node);
    },
    [mapRef],
  );

  const handleCameraRef = useCallback(
    (node: CameraRef | null) => {
      internalCameraRef.current = node;
      assignRef(cameraRef, node);
    },
    [cameraRef],
  );

  const [readyMapKey, setReadyMapKey] = useState<string | null>(null);
  const [styleLoadError, setStyleLoadError] = useState(false);
  const [styleReloadKey, setStyleReloadKey] = useState(0);
  // A new map for each scheme: changing the style of a mounted one drops the zone patterns and puts
  // the location under the zones.
  const mapKey = `${scheme}-${styleReloadKey}`;
  const isMapReady = readyMapKey === mapKey;
  const loadedMapKeyRef = useRef<string | null>(null);
  const lastViewRef = useRef<{ center: LngLat; zoom: number }>({
    center: DEFAULT_MAP_CENTER,
    zoom: DEFAULT_CITY_ZOOM,
  });

  useEffect(() => {
    onStyleErrorChange?.(styleLoadError);
  }, [onStyleErrorChange, styleLoadError]);

  // DEF-003: in Airplane Mode with an empty tile cache, MapLibre Android can wait silently without
  // firing `onDidFailLoadingMap`. Surface the offline retry banner after `styleLoadTimeoutMs`
  // while still clearing it automatically if the style recovers once network returns.
  useEffect(() => {
    if (!nativeAvailable || !isFocused || isMapReady || styleLoadError) {
      return undefined;
    }

    const timer = setTimeout(() => {
      // The style can finish loading just before this runs, with `isMapReady` still to be rendered.
      if (loadedMapKeyRef.current !== mapKey) {
        setStyleLoadError(true);
      }
    }, styleLoadTimeoutMs);

    return () => {
      clearTimeout(timer);
    };
  }, [isFocused, isMapReady, mapKey, nativeAvailable, styleLoadError, styleLoadTimeoutMs]);

  const {
    permissionSnapshot,
    userCoordinate,
    coordinateSource,
    isLocating,
    isEnablingServices,
    locationError,
    clearLocationError,
    resolveCurrentCoordinate,
    promptEnableDeviceLocation,
  } = useMapLocation(refreshTrigger, nativeAvailable && isFocused, locationTimeoutMs);

  const mapStyle = useMemo(() => resolveMapStyle(scheme), [scheme]);
  const isLocationGranted = permissionSnapshot.level === 'granted';
  const isServicesDisabledWithPermission =
    permissionSnapshot.level === 'services_disabled' && permissionSnapshot.foregroundGranted;

  const easeCameraToCoordinate = useCallback((coordinate: LngLat): boolean => {
    const camera = internalCameraRef.current;
    if (!camera) {
      return false;
    }

    try {
      camera.easeTo({
        center: coordinate,
        zoom: USER_LOCATION_ZOOM,
        duration: motion.base,
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const openLocationPermissions = useCallback(() => {
    if (onOpenLocationPermissions) {
      onOpenLocationPermissions();
      return;
    }

    router.push('/onboarding/permissions?from=map' as Href);
  }, [onOpenLocationPermissions, router]);

  useEffect(() => {
    if (!onUserLocationChange) {
      return;
    }

    const nextCoordinate: LngLat | null = isLocationGranted ? userCoordinate : null;
    const prevCoordinate = lastEmittedLocationRef.current;
    const unchanged =
      prevCoordinate !== undefined &&
      ((prevCoordinate === null && nextCoordinate === null) ||
        (prevCoordinate !== null &&
          nextCoordinate !== null &&
          prevCoordinate[0] === nextCoordinate[0] &&
          prevCoordinate[1] === nextCoordinate[1]));

    if (unchanged) {
      return;
    }

    lastEmittedLocationRef.current = nextCoordinate;
    onUserLocationChange(nextCoordinate);
  }, [isLocationGranted, onUserLocationChange, userCoordinate]);

  useEffect(() => {
    if (
      !nativeAvailable ||
      !isFocused ||
      !isMapReady ||
      !isLocationGranted ||
      !userCoordinate ||
      !coordinateSource
    ) {
      return;
    }

    if (hasUserInteractedRef.current) {
      return;
    }

    const shouldCenter =
      autoCenteredLevelRef.current === 'none' ||
      (autoCenteredLevelRef.current === 'cached' && coordinateSource === 'fresh');

    if (!shouldCenter) {
      return;
    }

    if (easeCameraToCoordinate(userCoordinate)) {
      autoCenteredLevelRef.current = coordinateSource;
    }
  }, [
    coordinateSource,
    easeCameraToCoordinate,
    isFocused,
    isLocationGranted,
    isMapReady,
    nativeAvailable,
    userCoordinate,
  ]);

  const handleEnableDeviceLocation = useCallback(async () => {
    const { coordinate } = await promptEnableDeviceLocation();
    if (!coordinate) {
      return;
    }

    hasUserInteractedRef.current = false;
    if (easeCameraToCoordinate(coordinate)) {
      autoCenteredLevelRef.current = 'fresh';
    }
  }, [easeCameraToCoordinate, promptEnableDeviceLocation]);

  const handleLocationBannerPress = useCallback(() => {
    if (isServicesDisabledWithPermission) {
      void handleEnableDeviceLocation();
      return;
    }

    openLocationPermissions();
  }, [handleEnableDeviceLocation, isServicesDisabledWithPermission, openLocationPermissions]);

  const handleRecenterPress = useCallback(async () => {
    if (isServicesDisabledWithPermission) {
      await handleEnableDeviceLocation();
      return;
    }

    if (!isLocationGranted) {
      openLocationPermissions();
      return;
    }

    const coordinate = await resolveCurrentCoordinate();
    if (!coordinate) {
      return;
    }

    hasUserInteractedRef.current = false;
    if (easeCameraToCoordinate(coordinate)) {
      autoCenteredLevelRef.current = 'fresh';
    }
  }, [
    easeCameraToCoordinate,
    handleEnableDeviceLocation,
    isLocationGranted,
    isServicesDisabledWithPermission,
    openLocationPermissions,
    resolveCurrentCoordinate,
  ]);

  const handleRegionDidChange = useCallback(
    (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      if (event.nativeEvent.userInteraction) {
        hasUserInteractedRef.current = true;
      }

      const { center, zoom, bearing, pitch, bounds } = event.nativeEvent;
      lastViewRef.current = { center, zoom };
      if (!onViewportChange) {
        return;
      }

      hasEmittedInitialViewportRef.current = true;
      onViewportChange({
        center,
        zoom,
        bearing,
        pitch,
        bounds,
        bboxParam: formatBboxParam(bounds),
      });
    },
    [onViewportChange],
  );

  const handleMapPress = useCallback(
    (event: NativeSyntheticEvent<PressEvent> | NativeSyntheticEvent<PressEventWithFeatures>) => {
      if (!onMapPress) {
        return;
      }

      onMapPress(event.nativeEvent.lngLat);
    },
    [onMapPress],
  );

  const handleStyleLoaded = useCallback(() => {
    loadedMapKeyRef.current = mapKey;
    setStyleLoadError(false);
    setReadyMapKey(mapKey);

    if (!onViewportChange || hasEmittedInitialViewportRef.current) {
      return;
    }

    const map = internalMapRef.current;
    if (!map || typeof map.getViewState !== 'function') {
      return;
    }

    void map
      .getViewState()
      .then((viewState) => {
        if (!mountedRef.current || hasEmittedInitialViewportRef.current) {
          return;
        }
        hasEmittedInitialViewportRef.current = true;
        onViewportChange({
          center: viewState.center,
          zoom: viewState.zoom,
          bearing: viewState.bearing,
          pitch: viewState.pitch,
          bounds: viewState.bounds,
          bboxParam: formatBboxParam(viewState.bounds),
        });
      })
      .catch(() => {
        // Ignore if native view is still attaching; subsequent onRegionDidChange will emit.
      });
  }, [mapKey, onViewportChange]);

  const handleStyleFailed = useCallback(() => {
    setStyleLoadError(true);
  }, []);

  const handleRetryStyle = useCallback(() => {
    autoCenteredLevelRef.current = 'none';
    hasUserInteractedRef.current = false;
    hasEmittedInitialViewportRef.current = false;
    setStyleLoadError(false);
    setReadyMapKey(null);
    lastViewRef.current = { center: DEFAULT_MAP_CENTER, zoom: DEFAULT_CITY_ZOOM };
    setStyleReloadKey((current) => current + 1);
    onRetryStyle?.();
  }, [onRetryStyle]);

  if (!nativeAvailable) {
    return (
      <View style={styles.fallbackContainer} testID="map-unsupported-fallback">
        <Card style={styles.fallbackCard}>
          <Icon name="map" />
          <Text style={styles.fallbackTitle}>{t('map.unsupported.title')}</Text>
          <Text style={styles.fallbackBody}>{t('map.unsupported.body')}</Text>
        </Card>
      </View>
    );
  }

  const { Map, Camera, UserLocation } = loadMapLibreModule();

  const showLocationBanner =
    !styleLoadError &&
    (permissionSnapshot.level === 'denied' ||
      permissionSnapshot.level === 'undetermined' ||
      permissionSnapshot.level === 'services_disabled');

  const showLocationError = !styleLoadError && !showLocationBanner && Boolean(locationError);

  const bannerTitle = isServicesDisabledWithPermission
    ? t('map.locationBanner.servicesTitle')
    : t('map.locationBanner.permissionTitle');

  const bannerBody = isServicesDisabledWithPermission
    ? t('map.locationBanner.servicesBody')
    : t('map.locationBanner.permissionBody');

  return (
    <View style={styles.container} testID="map-screen-root">
      <Map
        key={mapKey}
        ref={handleMapRef}
        testID="map-native-view"
        style={styles.map}
        mapStyle={mapStyle}
        attribution
        logo={false}
        compass
        compassHiddenFacingNorth
        compassPosition={{
          top: insets.top + layout.minTouchTargetSize + spacing.lg,
          right: spacing.md,
        }}
        attributionPosition={{ bottom: spacing.sm, left: spacing.sm }}
        tintColor={colors.text.secondary}
        onRegionDidChange={handleRegionDidChange}
        onPress={handleMapPress}
        onDidFinishLoadingStyle={handleStyleLoaded}
        onDidFinishLoadingMap={handleStyleLoaded}
        onDidFailLoadingMap={handleStyleFailed}
      >
        <Camera
          ref={handleCameraRef}
          testID="map-camera"
          initialViewState={lastViewRef.current}
          minZoom={MIN_MAP_ZOOM}
          maxZoom={MAX_MAP_ZOOM}
        />

        {isLocationGranted && isFocused ? <UserLocation animated accuracy /> : null}

        {children}
      </Map>

      {/* Covers MapLibre Android's default beige OpenGL surface until the vector style finishes
          loading so dark mode offline never flashes a light/beige background. */}
      {!isMapReady ? (
        <View
          pointerEvents="none"
          style={styles.mapLoadingBackdrop}
          testID="map-loading-backdrop"
        />
      ) : null}

      <View style={styles.topOverlay} pointerEvents="box-none">
        {styleLoadError ? (
          <Notice
            icon="wifi-off"
            message={t('map.errors.styleLoadFailed')}
            variant="floating"
            action={{
              label: t('map.errors.retry'),
              onPress: handleRetryStyle,
              testID: 'map-style-retry-button',
            }}
            testID="map-style-error-banner"
          />
        ) : null}

        {showLocationBanner ? (
          <Pressable
            onPress={handleLocationBannerPress}
            disabled={isEnablingServices}
            accessibilityRole="button"
            accessibilityLabel={`${bannerTitle}. ${bannerBody}`}
            style={({ pressed }) => pressed && styles.noticePressed}
            testID="map-enable-location-button"
          >
            <Notice
              icon="map-pin-off"
              title={bannerTitle}
              message={bannerBody}
              variant="floating"
              testID="map-location-banner"
            />
          </Pressable>
        ) : null}

        {showLocationError ? (
          <Notice
            icon="alert-circle"
            message={t('map.errors.locationUnavailable')}
            variant="floating"
            action={{
              label: t('map.errors.dismiss'),
              onPress: clearLocationError,
              testID: 'map-location-error-dismiss',
            }}
            testID="map-location-error-banner"
          />
        ) : null}

        {notices}

        {title && !styleLoadError && !showLocationBanner && !showLocationError && !notices ? (
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
      </View>

      <View style={styles.controls} pointerEvents="box-none">
        {controls}
        <MapButton
          label={isLocating || isEnablingServices ? t('map.recentering') : t('map.recenterLabel')}
          onPress={() => {
            void handleRecenterPress();
          }}
          disabled={isLocating || isEnablingServices}
          testID="map-recenter-button"
        >
          {isLocating || isEnablingServices ? (
            <ActivityIndicator size="small" color={colors.text.primary} />
          ) : (
            <Icon name="current-location" />
          )}
        </MapButton>
      </View>
    </View>
  );
}

export type MapButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isExpanded?: boolean;
  children: React.ReactNode;
  testID?: string;
};

/** Round button over the map. */
export function MapButton({
  label,
  onPress,
  disabled = false,
  isExpanded,
  children,
  testID,
}: MapButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, 0), [colors]);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, expanded: isExpanded }}
      style={({ pressed }) => [styles.mapButton, pressed && styles.mapButtonPressed]}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

function createStyles(colors: ColorPalette, topInset: number) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    map: {
      flex: 1,
      backgroundColor: colors.background.primary,
    },
    mapLoadingBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.background.primary,
    },
    topOverlay: {
      position: 'absolute',
      top: topInset + spacing.sm,
      left: spacing.lg,
      right: spacing.lg,
      gap: spacing.sm,
    },
    title: {
      ...typography.scale.titleTab,
      color: colors.text.primary,
      textShadowColor: colors.background.primary,
      textShadowRadius: spacing.sm,
    },
    noticePressed: { opacity: opacity.pressed },
    controls: {
      position: 'absolute',
      right: spacing.lg,
      bottom: spacing.lg,
      flexDirection: 'row',
      gap: spacing.sm + 2,
    },
    mapButton: {
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      borderRadius: radius.full,
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mapButtonPressed: { backgroundColor: colors.background.elevated },
    fallbackContainer: {
      flex: 1,
      backgroundColor: colors.background.primary,
      justifyContent: 'center',
      padding: spacing.lg,
    },
    fallbackCard: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    fallbackTitle: {
      ...typography.scale.titleMd,
      color: colors.text.primary,
      textAlign: 'center',
    },
    fallbackBody: {
      ...typography.scale.body,
      color: colors.text.secondary,
      textAlign: 'center',
    },
  });
}
