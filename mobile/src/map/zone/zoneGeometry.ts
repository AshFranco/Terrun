import type { components } from '@/api/schema';

/**
 * Turns the zone geometry returned by `GET /zones/{h3}` into screen coordinates (CTZ-44, LLD §3.3).
 * The API sends every polygon as GeoJSON `[lon, lat]` rings, so no H3 library is needed on the phone.
 */

export type ZoneGeometry = components['schemas']['ZoneGeometry'];
export type SubCell = components['schemas']['SubCellResponse'];

export type ScreenPoint = { x: number; y: number };

export type ProjectedSubCell = {
  position: number;
  isVisited: boolean;
  points: ScreenPoint[];
  centre: ScreenPoint;
};

export type ProjectedZone = {
  outline: ScreenPoint[];
  subCells: ProjectedSubCell[];
};

/** Number of sub-cells in a zone: an H3 cell always has 7 children. Structural, not a game rule. */
export const SUB_CELLS_PER_ZONE = 7;

/** Outer ring of a GeoJSON polygon without the closing point that repeats the first one. */
export function outerRing(geometry: ZoneGeometry): [number, number][] {
  const ring = (geometry.coordinates[0] ?? []).map(
    (pair) => [pair[0] ?? 0, pair[1] ?? 0] as [number, number],
  );
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (ring.length > 1 && first && last && first[0] === last[0] && first[1] === last[1]) {
    ring.pop();
  }
  return ring;
}

function centroid(points: ScreenPoint[]): ScreenPoint {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/**
 * Projects the zone into a `size` × `size` square with `padding` on every side.
 * Uses a local equirectangular projection around `center` (longitudes scaled by cos(latitude)),
 * accurate for an area of a few hundred metres and enough to keep the hexagons regular.
 * Screen y grows downwards, so latitudes are inverted.
 */
export function projectZone(
  zone: { geometry: ZoneGeometry; subCells: SubCell[]; center: number[] },
  size: number,
  padding = 0,
): ProjectedZone {
  const [lon0 = 0, lat0 = 0] = zone.center;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const toLocal = ([lon, lat]: [number, number]) => ({ x: (lon - lon0) * kx, y: -(lat - lat0) });

  const outlineLocal = outerRing(zone.geometry).map(toLocal);
  const cellsLocal = [...zone.subCells]
    .sort((a, b) => a.position - b.position)
    .map((cell) => ({ cell, points: outerRing(cell.geometry).map(toLocal) }));

  const all = [...outlineLocal, ...cellsLocal.flatMap((c) => c.points)];
  if (all.length === 0) {
    return { outline: [], subCells: [] };
  }
  const minX = Math.min(...all.map((p) => p.x));
  const maxX = Math.max(...all.map((p) => p.x));
  const minY = Math.min(...all.map((p) => p.y));
  const maxY = Math.max(...all.map((p) => p.y));
  const extent = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (size - 2 * padding) / extent;
  const offsetX = size / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = size / 2 - ((minY + maxY) / 2) * scale;
  const toScreen = (p: ScreenPoint): ScreenPoint => ({
    x: p.x * scale + offsetX,
    y: p.y * scale + offsetY,
  });

  return {
    outline: outlineLocal.map(toScreen),
    subCells: cellsLocal.map(({ cell, points }) => {
      const screen = points.map(toScreen);
      return {
        position: cell.position,
        isVisited: cell.isVisited,
        points: screen,
        centre: centroid(screen),
      };
    }),
  };
}

/** Same bit layout as the backend (`ZoneMask.Bit`): bit `i` is the sub-cell at position `i`. */
export function maskFromSubCells(subCells: SubCell[]): number {
  return subCells.reduce((mask, cell) => (cell.isVisited ? mask | (1 << cell.position) : mask), 0);
}

/** True when the drawn sub-cells match the progress mask the API reports (CTZ-44 criterion). */
export function matchesCellMask(subCells: SubCell[], cellMask: number): boolean {
  return maskFromSubCells(subCells) === cellMask;
}

export function toSvgPoints(points: ScreenPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}
