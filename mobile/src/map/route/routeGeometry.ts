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
