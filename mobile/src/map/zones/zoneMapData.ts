import type { LngLatBounds } from '@maplibre/maplibre-react-native';

import {
  isValidZoneH3,
  type ZoneFeature,
  type ZoneFeatureCollection,
  type ZoneStatus,
} from '@/api';

import { getH3 } from './h3Client';

export type MapZoneFeatureProperties = {
  h3: string;
  status: ZoneStatus;
  myProgress: number;
  isConquered: boolean;
};

export type ZonesGeoJsonCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon,
  MapZoneFeatureProperties
>;

export type OwnedInnerBorderCollection = GeoJSON.FeatureCollection<GeoJSON.Polygon, { h3: string }>;

export type OwnedClockPointsCollection = GeoJSON.FeatureCollection<GeoJSON.Point, { h3: string }>;

export const EMPTY_ZONES_GEOJSON: ZonesGeoJsonCollection = {
  type: 'FeatureCollection',
  features: [],
};

export const EMPTY_INNER_BORDER_GEOJSON: OwnedInnerBorderCollection = {
  type: 'FeatureCollection',
  features: [],
};

export const EMPTY_CLOCK_POINTS_GEOJSON: OwnedClockPointsCollection = {
  type: 'FeatureCollection',
  features: [],
};

/** Fallback H3 zone resolution when `/settings/public` has not settled yet (`LLD §3.3`). */
export const DEFAULT_ZONE_RESOLUTION = 9;

/** Safety cap matching `RNF-05` (`2.000` zones) so oversized viewports never stall JS. */
export const MAX_FREE_ZONES_CELLS = 2000;

/** Maximum lat/lng span (degrees) for local free-cell synthesis before deferring to `422`. */
export const MAX_FREE_ZONES_BBOX_SPAN_DEG = 0.25;

/** Small padding (~200 m, ~1 res-9 H3 edge) so hexagons straddling viewport edges stay filled. */
const VIEWPORT_PADDING_DEG = 0.002;

/** Scale factor for the inner outline of `owned_by_me` hexagons (D-62 double border). */
const OWNED_INNER_RING_SCALE = 0.82;

function isValidRing(ring: readonly number[][] | undefined): ring is number[][] {
  if (!ring || ring.length < 4) {
    return false;
  }

  return ring.every(
    (point) =>
      Array.isArray(point) &&
      point.length >= 2 &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1]),
  );
}

function getOuterRing(feature: ZoneFeature): number[][] | null {
  const ring = feature.geometry?.coordinates?.[0];
  return isValidRing(ring) ? ring : null;
}

function computeRingCentroid(ring: readonly number[][]): [number, number] {
  // GeoJSON polygon rings repeat the first vertex as the closing vertex.
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  const isClosed = first[0] === last[0] && first[1] === last[1];
  const vertexCount = isClosed && ring.length > 1 ? ring.length - 1 : ring.length;

  let sumLng = 0;
  let sumLat = 0;
  for (let index = 0; index < vertexCount; index += 1) {
    const point = ring[index]!;
    sumLng += point[0]!;
    sumLat += point[1]!;
  }

  return [sumLng / vertexCount, sumLat / vertexCount];
}

function scaleRingTowardCentroid(
  ring: readonly number[][],
  centroid: readonly [number, number],
  scale: number,
): number[][] {
  return ring.map((point) => [
    centroid[0] + (point[0]! - centroid[0]) * scale,
    centroid[1] + (point[1]! - centroid[1]) * scale,
  ]);
}

function closeRing(ring: number[][]): number[][] {
  if (ring.length === 0) {
    return ring;
  }
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] === last[0] && first[1] === last[1]) {
    return ring;
  }
  return [...ring, [first[0]!, first[1]!]];
}

/**
 * Generates `free` GeoJSON hexagon features for every H3 cell covering `bounds` that was not
 * already returned by `GET /api/v1/zones?bbox=` (`CTZ-43`, `LLD §3.3`, `D-89`).
 */
export function computeFreeZonesInBounds(
  bounds: LngLatBounds,
  existingH3: ReadonlySet<string>,
  resolution = DEFAULT_ZONE_RESOLUTION,
): GeoJSON.Feature<GeoJSON.Polygon, MapZoneFeatureProperties>[] {
  const [west, south, east, north] = bounds;
  if (
    !Number.isFinite(west) ||
    !Number.isFinite(south) ||
    !Number.isFinite(east) ||
    !Number.isFinite(north) ||
    west >= east ||
    south >= north
  ) {
    return [];
  }

  const lngSpan = east - west;
  const latSpan = north - south;
  if (lngSpan > MAX_FREE_ZONES_BBOX_SPAN_DEG || latSpan > MAX_FREE_ZONES_BBOX_SPAN_DEG) {
    return [];
  }

  const safeResolution =
    Number.isInteger(resolution) && resolution >= 0 && resolution <= 15
      ? resolution
      : DEFAULT_ZONE_RESOLUTION;

  const minLng = Math.max(-180, west - VIEWPORT_PADDING_DEG);
  const maxLng = Math.min(180, east + VIEWPORT_PADDING_DEG);
  const minLat = Math.max(-90, south - VIEWPORT_PADDING_DEG);
  const maxLat = Math.min(90, north + VIEWPORT_PADDING_DEG);

  const paddedRing: [number, number][] = [
    [minLng, minLat],
    [maxLng, minLat],
    [maxLng, maxLat],
    [minLng, maxLat],
    [minLng, minLat],
  ];

  const exactRing: [number, number][] = [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];

  const { cellToBoundary, polygonToCells } = getH3();

  let cells: string[];
  try {
    cells = polygonToCells(paddedRing, safeResolution, true);
    if (cells.length > MAX_FREE_ZONES_CELLS) {
      // Near the API bbox ceiling (~zoom 11.8), drop the padding margin before capping so valid
      // 200 OK viewports still render their free cells.
      cells = polygonToCells(exactRing, safeResolution, true);
    }
  } catch {
    return [];
  }

  if (cells.length === 0 || cells.length > MAX_FREE_ZONES_CELLS) {
    return [];
  }

  const freeFeatures: GeoJSON.Feature<GeoJSON.Polygon, MapZoneFeatureProperties>[] = [];

  for (const rawCell of cells) {
    const h3 = rawCell.toLowerCase();
    if (existingH3.has(h3) || !isValidZoneH3(h3)) {
      continue;
    }

    const boundary = closeRing(cellToBoundary(h3, true));
    if (boundary.length < 4) {
      continue;
    }

    freeFeatures.push({
      type: 'Feature',
      id: h3,
      geometry: {
        type: 'Polygon',
        coordinates: [boundary],
      },
      properties: {
        h3,
        status: 'free',
        myProgress: 0,
        isConquered: false,
      },
    });
  }

  return freeFeatures;
}

export type ToZonesGeoJsonOptions = {
  /** Visible viewport bounds for a `200 OK` response; omitted on `422 BBOX_TOO_LARGE`. */
  bounds?: LngLatBounds | null;
  /** H3 resolution from `/settings/public` (`territory.zoneResolution`, fallback `9`). */
  resolution?: number;
};

/**
 * Converts `GET /api/v1/zones?bbox=` into a strictly validated GeoJSON FeatureCollection for
 * MapLibre `<GeoJSONSource>`, completing untouched visible H3 cells as `free` (`LLD §3.3`, `D-89`).
 * When `collection` is `undefined` (not loaded yet or `422 BBOX_TOO_LARGE`), returns empty without
 * computing local H3 cells.
 */
export function toZonesGeoJson(
  collection: ZoneFeatureCollection | undefined,
  options?: ToZonesGeoJsonOptions,
): ZonesGeoJsonCollection {
  if (!collection) {
    return EMPTY_ZONES_GEOJSON;
  }

  const features: GeoJSON.Feature<GeoJSON.Polygon, MapZoneFeatureProperties>[] = [];
  const existingH3 = new Set<string>();

  for (const feature of collection.features ?? []) {
    const rawH3 = feature.properties?.h3;
    if (!isValidZoneH3(rawH3)) {
      continue;
    }

    const outerRing = getOuterRing(feature);
    if (!outerRing) {
      continue;
    }

    const h3 = rawH3.toLowerCase();
    existingH3.add(h3);
    features.push({
      type: 'Feature',
      id: h3,
      geometry: {
        type: 'Polygon',
        coordinates: feature.geometry.coordinates,
      },
      properties: {
        h3,
        status: feature.properties.status,
        myProgress: feature.properties.myProgress,
        isConquered: feature.properties.isConquered,
      },
    });
  }

  if (options?.bounds) {
    const freeZones = computeFreeZonesInBounds(options.bounds, existingH3, options.resolution);
    features.push(...freeZones);
  }

  return features.length > 0 ? { type: 'FeatureCollection', features } : EMPTY_ZONES_GEOJSON;
}

/**
 * Builds the inner scaled rings and centroid points needed to draw the D-62 double border and
 * clock icon on `owned_by_me` hexagons regardless of polygon ring winding order.
 */
export function buildOwnedZoneDecorations(collection: ZoneFeatureCollection | undefined): {
  innerBorders: OwnedInnerBorderCollection;
  clockPoints: OwnedClockPointsCollection;
} {
  if (!collection?.features?.length) {
    return {
      innerBorders: EMPTY_INNER_BORDER_GEOJSON,
      clockPoints: EMPTY_CLOCK_POINTS_GEOJSON,
    };
  }

  const borderFeatures: GeoJSON.Feature<GeoJSON.Polygon, { h3: string }>[] = [];
  const clockFeatures: GeoJSON.Feature<GeoJSON.Point, { h3: string }>[] = [];

  for (const feature of collection.features) {
    if (feature.properties?.status !== 'owned_by_me') {
      continue;
    }

    const rawH3 = feature.properties.h3;
    if (!isValidZoneH3(rawH3)) {
      continue;
    }

    const outerRing = getOuterRing(feature);
    if (!outerRing) {
      continue;
    }

    const h3 = rawH3.toLowerCase();
    const centroid = computeRingCentroid(outerRing);
    const innerRing = scaleRingTowardCentroid(outerRing, centroid, OWNED_INNER_RING_SCALE);

    borderFeatures.push({
      type: 'Feature',
      id: `${h3}-inner`,
      geometry: {
        type: 'Polygon',
        coordinates: [innerRing],
      },
      properties: { h3 },
    });

    clockFeatures.push({
      type: 'Feature',
      id: `${h3}-clock`,
      geometry: {
        type: 'Point',
        coordinates: centroid,
      },
      properties: { h3 },
    });
  }

  return {
    innerBorders:
      borderFeatures.length > 0
        ? { type: 'FeatureCollection', features: borderFeatures }
        : EMPTY_INNER_BORDER_GEOJSON,
    clockPoints:
      clockFeatures.length > 0
        ? { type: 'FeatureCollection', features: clockFeatures }
        : EMPTY_CLOCK_POINTS_GEOJSON,
  };
}

/**
 * Extracts the first valid lowercase 15-character H3 index from a MapLibre GeoJSONSource press
 * event's feature list.
 */
export function extractPressedZoneH3(
  features: readonly GeoJSON.Feature[] | undefined,
): string | null {
  if (!features?.length) {
    return null;
  }

  for (const feature of features) {
    const candidate = (feature.properties as { h3?: unknown } | null)?.h3;
    if (isValidZoneH3(candidate)) {
      return candidate.toLowerCase();
    }
  }

  return null;
}
