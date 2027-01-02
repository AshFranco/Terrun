import type { NeighborhoodGeometry } from '@/api';

export const BOUNDARY_VIEWBOX_WIDTH = 240;
export const BOUNDARY_VIEWBOX_HEIGHT = 136;
const VIEWBOX_PADDING = 14;

/** `[west, south, east, north]`. */
export type NeighborhoodBounds = [number, number, number, number];

/** Box around a neighborhood, or `null` when its geometry has no area to show. */
export function computeNeighborhoodBounds(
  geometry: NeighborhoodGeometry | null | undefined,
): NeighborhoodBounds | null {
  const points = (geometry?.coordinates ?? [])
    .flat(2)
    .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
  if (points.length < 3) {
    return null;
  }
  const lons = points.map(([lon]) => lon!);
  const lats = points.map(([, lat]) => lat!);
  const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b));
  const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b));
  return [least(lons), least(lats), most(lons), most(lats)];
}

/**
 * Projects a GeoJSON `MultiPolygon` (`[lon, lat]` rings) into a normalized SVG path string inside
 * `BOUNDARY_VIEWBOX_WIDTH × BOUNDARY_VIEWBOX_HEIGHT`, applying cosine latitude scaling so
 * neighborhood silhouettes keep their geographic aspect ratio (`CTZ-95`, `P-34`).
 */
export function buildNeighborhoodSvgPath(
  geometry: NeighborhoodGeometry | null | undefined,
): string | null {
  const bounds = computeNeighborhoodBounds(geometry);
  if (!geometry || !bounds) {
    return null;
  }
  const [minLon, minLat, maxLon, maxLat] = bounds;

  const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const lonScaleFactor = Math.max(0.2, Math.cos(midLatRad));
  const geoWidth = Math.max((maxLon - minLon) * lonScaleFactor, 1e-6);
  const geoHeight = Math.max(maxLat - minLat, 1e-6);

  const usableWidth = BOUNDARY_VIEWBOX_WIDTH - VIEWBOX_PADDING * 2;
  const usableHeight = BOUNDARY_VIEWBOX_HEIGHT - VIEWBOX_PADDING * 2;
  const scale = Math.min(usableWidth / geoWidth, usableHeight / geoHeight);

  const drawnWidth = geoWidth * scale;
  const drawnHeight = geoHeight * scale;
  const offsetX = (BOUNDARY_VIEWBOX_WIDTH - drawnWidth) / 2;
  const offsetY = (BOUNDARY_VIEWBOX_HEIGHT - drawnHeight) / 2;

  const segments: string[] = [];

  for (const polygon of geometry.coordinates) {
    for (const ring of polygon) {
      let started = false;
      for (const coord of ring) {
        const lon = coord[0];
        const lat = coord[1];
        if (
          typeof lon !== 'number' ||
          typeof lat !== 'number' ||
          !Number.isFinite(lon) ||
          !Number.isFinite(lat)
        ) {
          continue;
        }
        const x = offsetX + (lon - minLon) * lonScaleFactor * scale;
        const y = offsetY + (maxLat - lat) * scale;
        const roundedX = Math.round(x * 100) / 100;
        const roundedY = Math.round(y * 100) / 100;
        segments.push(`${started ? 'L' : 'M'}${roundedX},${roundedY}`);
        started = true;
      }
      if (started) {
        segments.push('Z');
      }
    }
  }

  return segments.length > 0 ? segments.join(' ') : null;
}
