import { Ionicons } from '@expo/vector-icons';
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

import { Button, Card } from '@/components';
import { t } from '@/i18n';
import {
  icon,
  layout,
  motion,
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
  resolveMapStyleUrl,
} from './mapConfig';
import { useMapLocation } from './useMapLocation';

/**
 * Space kept at the top of the map for its control (the legend button of P-07, CTZ-54). The
 * banners and the compass go below it, as in the approved P-07 design.
 */
const TOP_CONTROLS_HEIGHT = spacing.md + layout.minTouchTargetSize + spacing.md;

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
  /** React Native UI overlays rendered above the map canvas (e.g. bottom cards or filter chips). */
  overlay?: React.ReactNode;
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
  overlay,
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
  const styles = useMemo(() => createStyles(colors), [colors]);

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

  const [isMapReady, setIsMapReady] = useState(false);
  const [styleLoadError, setStyleLoadError] = useState(false);
  const [styleReloadKey, setStyleReloadKey] = useState(0);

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
      setStyleLoadError(true);
    }, styleLoadTimeoutMs);

    return () => {
      clearTimeout(timer);
    };
  }, [isFocused, isMapReady, nativeAvailable, styleLoadError, styleLoadTimeoutMs, styleReloadKey]);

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

  const styleUrl = useMemo(() => resolveMapStyleUrl(scheme), [scheme]);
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

      if (!onViewportChange) {
        return;
      }

      hasEmittedInitialViewportRef.current = true;
      const { center, zoom, bearing, pitch, bounds } = event.nativeEvent;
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
    setStyleLoadError(false);
    setIsMapReady(true);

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
  }, [onViewportChange]);

  const handleStyleFailed = useCallback(() => {
    setStyleLoadError(true);
  }, []);

  const handleRetryStyle = useCallback(() => {
    autoCenteredLevelRef.current = 'none';
    hasUserInteractedRef.current = false;
    hasEmittedInitialViewportRef.current = false;
    setStyleLoadError(false);
    setIsMapReady(false);
    setStyleReloadKey((current) => current + 1);
    onRetryStyle?.();
  }, [onRetryStyle]);

  if (!nativeAvailable) {
    return (
      <View style={styles.fallbackContainer} testID="map-unsupported-fallback">
        <Card style={styles.fallbackCard}>
          <Ionicons name="map-outline" size={icon.size} color={colors.brand.primary} />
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

  const bannerTitle = isServicesDisabledWithPermission
    ? t('map.locationBanner.servicesTitle')
    : t('map.locationBanner.permissionTitle');

  const bannerBody = isServicesDisabledWithPermission
    ? t('map.locationBanner.servicesBody')
    : t('map.locationBanner.permissionBody');

  return (
    <View style={styles.container} testID="map-screen-root">
      <Map
        key={styleReloadKey}
        ref={handleMapRef}
        testID="map-native-view"
        style={styles.map}
        mapStyle={styleUrl}
        attribution
        logo={false}
        compass
        compassHiddenFacingNorth
        compassPosition={{ top: TOP_CONTROLS_HEIGHT, right: spacing.md }}
        tintColor={colors.brand.primary}
        onRegionDidChange={handleRegionDidChange}
        onPress={handleMapPress}
        onDidFinishLoadingStyle={handleStyleLoaded}
        onDidFinishLoadingMap={handleStyleLoaded}
        onDidFailLoadingMap={handleStyleFailed}
      >
        <Camera
          ref={handleCameraRef}
          testID="map-camera"
          initialViewState={{
            center: DEFAULT_MAP_CENTER,
            zoom: DEFAULT_CITY_ZOOM,
          }}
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

      {styleLoadError ? (
        <View style={styles.topOverlay} pointerEvents="box-none">
          <Card style={styles.bannerCard} testID="map-style-error-banner">
            <Text style={styles.bannerBody}>{t('map.errors.styleLoadFailed')}</Text>
            <Button
              label={t('map.errors.retry')}
              variant="secondary"
              onPress={handleRetryStyle}
              testID="map-style-retry-button"
            />
          </Card>
        </View>
      ) : null}

      {showLocationBanner ? (
        <View style={styles.topOverlay} pointerEvents="box-none">
          <Pressable
            onPress={handleLocationBannerPress}
            disabled={isEnablingServices}
            accessibilityRole="button"
            accessibilityLabel={`${bannerTitle}. ${bannerBody}`}
            testID="map-enable-location-button"
          >
            {({ pressed }) => (
              <Card
                style={[
                  styles.clickableBannerCard,
                  isServicesDisabledWithPermission && styles.servicesWarningBannerCard,
                  pressed && styles.clickableBannerPressed,
                ]}
                testID="map-location-banner"
              >
                <View style={styles.bannerIconBadge}>
                  <Ionicons
                    name="location-outline"
                    size={spacing.lg + spacing.xs}
                    color={colors.text.primary}
                  />
                  {isServicesDisabledWithPermission ? (
                    <View
                      pointerEvents="none"
                      style={styles.iconSlash}
                      testID="map-location-off-slash"
                    />
                  ) : null}
                </View>

                <View style={styles.bannerTextGroup}>
                  <Text style={styles.bannerTitle}>{bannerTitle}</Text>
                  <Text style={styles.bannerSubtitle}>{bannerBody}</Text>
                </View>

                <View style={styles.bannerTrailing}>
                  {isEnablingServices ? (
                    <ActivityIndicator size="small" color={colors.text.primary} />
                  ) : (
                    <Ionicons
                      name="chevron-forward"
                      size={spacing.lg + spacing.xs}
                      color={colors.text.primary}
                    />
                  )}
                </View>
              </Card>
            )}
          </Pressable>
        </View>
      ) : null}

      {!styleLoadError && !showLocationBanner && locationError ? (
        <View style={styles.topOverlay} pointerEvents="box-none">
          <Card style={styles.errorRowCard} testID="map-location-error-banner">
            <Text style={styles.bannerBody}>{t('map.errors.locationUnavailable')}</Text>
            <Pressable
              onPress={clearLocationError}
              accessibilityRole="button"
              accessibilityLabel={t('map.errors.dismiss')}
              style={styles.dismissButton}
              testID="map-location-error-dismiss"
            >
              <Ionicons name="close" size={icon.size} color={colors.text.secondary} />
            </Pressable>
          </Card>
        </View>
      ) : null}

      {overlay}

      <Pressable
        onPress={() => {
          void handleRecenterPress();
        }}
        disabled={isLocating || isEnablingServices}
        accessibilityRole="button"
        accessibilityLabel={
          isLocating || isEnablingServices ? t('map.recentering') : t('map.recenterLabel')
        }
        style={({ pressed }) => [styles.recenterButton, pressed && styles.recenterButtonPressed]}
        testID="map-recenter-button"
      >
        {isLocating || isEnablingServices ? (
          <ActivityIndicator size="small" color={colors.brand.primary} />
        ) : (
          <Ionicons
            name={isLocationGranted ? 'locate' : 'locate-outline'}
            size={icon.size}
            color={isLocationGranted ? colors.brand.primary : colors.text.primary}
          />
        )}
      </Pressable>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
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
      top: TOP_CONTROLS_HEIGHT,
      left: spacing.md,
      right: spacing.md,
    },
    bannerCard: {
      gap: spacing.sm,
      borderColor: colors.border.strong,
    },
    clickableBannerCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      borderColor: colors.border.strong,
    },
    servicesWarningBannerCard: {
      backgroundColor: colors.background.surface,
      borderColor: colors.text.secondary,
    },
    clickableBannerPressed: {
      backgroundColor: colors.background.elevated,
    },
    bannerIconBadge: {
      width: spacing.xxl,
      height: spacing.xxl,
      borderRadius: radius.full,
      backgroundColor: colors.background.elevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconSlash: {
      position: 'absolute',
      width: spacing.lg + spacing.xs,
      height: icon.stroke,
      borderRadius: radius.full,
      backgroundColor: colors.text.primary,
      transform: [{ rotate: '45deg' }],
    },
    bannerTextGroup: {
      flex: 1,
      gap: spacing.xs / 2,
    },
    bannerTrailing: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    bannerTitle: {
      ...typography.scale.label,
      color: colors.text.primary,
      ...typography.font.bold,
    },
    bannerSubtitle: {
      ...typography.scale.caption,
      color: colors.text.secondary,
      flexShrink: 1,
    },
    bannerBody: {
      ...typography.scale.body,
      color: colors.text.secondary,
      flexShrink: 1,
    },
    errorRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      borderColor: colors.border.strong,
    },
    dismissButton: {
      minWidth: layout.minTouchTargetSize,
      minHeight: layout.minTouchTargetSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recenterButton: {
      position: 'absolute',
      right: spacing.lg,
      bottom: spacing.lg,
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
      borderRadius: radius.full,
      backgroundColor: colors.background.surface,
      borderWidth: 1,
      borderColor: colors.border.strong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recenterButtonPressed: {
      backgroundColor: colors.background.elevated,
    },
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
