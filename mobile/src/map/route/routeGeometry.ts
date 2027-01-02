import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';

import type { ActivityRoute } from '@/api';
import { isValidCoordinate } from '@/map/base';

/** Half of the smallest box to frame (~55 m), so a very short route does not zoom to one spot. */
const MIN_HALF_SPAN_DEG = 0.0005;

export type RouteShape = { coordinates: LngLat[]; bounds: LngLatBounds };

/** The points of the official route and the box that frames them; null if there is no line. */
export function toRouteShape(route: ActivityRoute | undefined): RouteShape | null {
  const coordinates: LngLat[] = [];
  for (const [lon, lat] of route?.geometry?.coordinates ?? []) {
    if (lon !== undefined && lat !== undefined && isValidCoordinate(lon, lat)) {
      coordinates.push([lon, lat]);
    }
  }
  const [first] = coordinates;
  if (!first || coordinates.length < 2) {
    return null;
  }

  let [west, south] = first;
  let [east, north] = first;
  for (const [lon, lat] of coordinates) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  const centerLon = (west + east) / 2;
  const centerLat = (south + north) / 2;
  const halfLon = Math.max((east - west) / 2, MIN_HALF_SPAN_DEG);
  const halfLat = Math.max((north - south) / 2, MIN_HALF_SPAN_DEG);
  return {
    coordinates,
    bounds: [centerLon - halfLon, centerLat - halfLat, centerLon + halfLon, centerLat + halfLat],
  };
}

/** Side in dp of the whole world at zoom 0, as MapLibre draws it. */
const WORLD_SIZE = 512;
/** Closer than this the streets of a short route say nothing. */
const MAX_FIT_ZOOM = 16.5;

export type RouteFit = {
  center: LngLat;
  zoom: number;
  /** Every point of the route in the picture, from its top left corner. */
  points: [x: number, y: number][];
};

/** Position in the web Mercator square, from 0 to 1. */
function project([lon, lat]: readonly [number, number]): [number, number] {
  const sine = Math.sin((lat * Math.PI) / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)];
}

/** Camera that frames the route in a picture, and where the picture shows each of its points. */
export function fitRoute(
  { coordinates, bounds: [west, south, east, north] }: RouteShape,
  { width, height, padding }: { width: number; height: number; padding: number },
): RouteFit {
  const [left, top] = project([west, north]);
  const [right, bottom] = project([east, south]);
  const scale = Math.min(
    (width - padding * 2) / (right - left),
    (height - padding * 2) / (bottom - top),
  );
  const zoom = Math.min(MAX_FIT_ZOOM, Math.max(0, Math.log2(scale / WORLD_SIZE)));
  const size = WORLD_SIZE * 2 ** zoom;
  const middle = [(left + right) / 2, (top + bottom) / 2] as const;
  const centerLat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * middle[1]))) * 180) / Math.PI;

  return {
    center: [middle[0] * 360 - 180, centerLat],
    zoom,
    points: coordinates.map(([lon, lat]) => {
      const [x, y] = project([lon, lat]);
      return [(x - middle[0]) * size + width / 2, (y - middle[1]) * size + height / 2];
    }),
  };
}
