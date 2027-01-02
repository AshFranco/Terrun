import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { Platform, TurboModuleRegistry } from 'react-native';

import type { ColorSchemeName } from '@/theme';

import terrunDarkStyle from '../../../assets/map/terrun-dark-style.json';
import terrunLightStyle from '../../../assets/map/terrun-light-style.json';

export type MapLibreModule = typeof import('@maplibre/maplibre-react-native');

/**
 * Geometric center of the 6 initial Distrito Nacional neighborhoods in
 * `docs/producto/barrios/barrios-santo-domingo.geojson` (Paraíso, Serrallés, Piantini, Naco,
 * Evaristo Morales, Bella Vista). Used when GPS permission is not granted yet (`CTZ-21`).
 */
export const DEFAULT_MAP_CENTER: LngLat = [-69.938129, 18.465244];

/** City-level zoom framing the 6 Distrito Nacional neighborhoods cleanly. */
export const DEFAULT_CITY_ZOOM = 13;

/** Street and H3-zone zoom used when centering on the runner's current location. */
export const USER_LOCATION_ZOOM = 15;

export const MIN_MAP_ZOOM = 10;
export const MAX_MAP_ZOOM = 19;

/** Maximum age (ms) accepted for cached last-known GPS positions so stale cities are ignored. */
export const LAST_KNOWN_LOCATION_MAX_AGE_MS = 2 * 60 * 1000;

/** Fast wait (ms) for `Accuracy.Balanced` before falling back to hardware GPS (`Accuracy.High`). */
export const BALANCED_POSITION_TIMEOUT_MS = 3_500;

/** Maximum wait (ms) for a live GPS fix before falling back to recent cache or showing an error. */
export const CURRENT_POSITION_TIMEOUT_MS = 10_000;

/**
 * Maximum wait (ms) for MapLibre to finish loading its initial vector style before showing the
 * offline retry banner (`DEF-003`).
 */
export const MAP_STYLE_LOAD_TIMEOUT_MS = 8_000;

/**
 * OpenFreeMap public vector styles (`D-87`): MIT-licensed style JSON + OpenStreetMap ODbL data
 * with zero API keys or secrets in the binary.
 */
export const DEFAULT_DARK_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
export const DEFAULT_LIGHT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export const MAP_NATIVE_MODULE_NAME = 'MLRNMapViewModule';

function readValidHttpsUrl(rawUrl: string | undefined): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed || !trimmed.startsWith('https://')) {
    return undefined;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? trimmed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolves the active MapLibre vector style URL for the current theme scheme (`D-52`, `D-87`).
 *
 * The default parameters MUST stay literal `process.env.EXPO_PUBLIC_*` expressions so Expo Babel
 * inlines optional build-time overrides into release APKs.
 */
export function resolveMapStyleUrl(
  scheme: ColorSchemeName,
  rawDarkOverride: string | undefined = process.env.EXPO_PUBLIC_MAP_STYLE_DARK_URL,
  rawLightOverride: string | undefined = process.env.EXPO_PUBLIC_MAP_STYLE_LIGHT_URL,
): string {
  if (scheme === 'light') {
    return readValidHttpsUrl(rawLightOverride) ?? DEFAULT_LIGHT_MAP_STYLE_URL;
  }

  return readValidHttpsUrl(rawDarkOverride) ?? DEFAULT_DARK_MAP_STYLE_URL;
}

/** Layers of the Terrun style that mark where the zones go (`scripts/buildMapStyles.mjs`). */
export const MAP_LAYER_ANCHORS = {
  /** Fills go under the streets. */
  zoneFills: 'highway_path',
  /** Borders go above the small streets and under the water, which cuts them at the shore. */
  zoneBorders: 'water',
  /** From afar the joined zones go above the streets and under the names. */
  zonesFromAfar: 'terrun-sea-from-afar',
} as const;

/** A style set at build time replaces the Terrun style of that scheme. */
export function hasTerrunMapStyle(
  scheme: ColorSchemeName,
  rawDarkOverride: string | undefined = process.env.EXPO_PUBLIC_MAP_STYLE_DARK_URL,
  rawLightOverride: string | undefined = process.env.EXPO_PUBLIC_MAP_STYLE_LIGHT_URL,
): boolean {
  return readValidHttpsUrl(scheme === 'light' ? rawLightOverride : rawDarkOverride) === undefined;
}

/** What `<Map mapStyle>` gets: the bundled Terrun style, or the URL of any other. */
export function resolveMapStyle(scheme: ColorSchemeName): string | StyleSpecification {
  if (!hasTerrunMapStyle(scheme)) {
    return resolveMapStyleUrl(scheme);
  }
  const style = scheme === 'light' ? terrunLightStyle : terrunDarkStyle;
  return style as unknown as StyleSpecification;
}

/**
 * Checks whether a `[longitude, latitude]` pair is a finite WGS-84 coordinate.
 */
export function isValidCoordinate(longitude: number, latitude: number): boolean {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

/**
 * Formats MapLibre `[west, south, east, north]` bounds into the `bbox` query string expected by
 * `GET /api/v1/zones?bbox=` (`CTZ-43`) and `GET /api/v1/neighborhoods?bbox=` (`CTZ-95`).
 */
export function formatBboxParam(bounds: LngLatBounds): string {
  return bounds.map((value) => value.toFixed(6)).join(',');
}

/**
 * Checks whether the native MapLibre TurboModule (`MLRNMapViewModule`) is linked in the running
 * binary. Returns `false` in Expo Go and web so `P-07` renders a clean fallback instead of
 * triggering `TurboModuleRegistry.getEnforcing('MLRNMapViewModule')` at module import time (`D-87`).
 */
export function isNativeMapLibreAvailable(platformOs: string = Platform.OS): boolean {
  if (platformOs === 'web') {
    return false;
  }

  return TurboModuleRegistry.get(MAP_NATIVE_MODULE_NAME) !== null;
}

/**
 * Deferred load of `@maplibre/maplibre-react-native`: only call after
 * `isNativeMapLibreAvailable()` returns `true` so Expo Go never crashes on import (`D-87`).
 */
export function loadMapLibreModule(): MapLibreModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@maplibre/maplibre-react-native') as MapLibreModule;
}
