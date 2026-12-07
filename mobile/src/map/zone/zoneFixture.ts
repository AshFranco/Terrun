import type { SubCell, ZoneGeometry } from './zoneGeometry';

/**
 * Test fixture: a zone around Piantini (Santo Domingo) built like an H3 resolution-9 cell and its 7
 * resolution-10 children, in GeoJSON `[lon, lat]` like `GET /zones/{h3}` returns it.
 */
const CENTER: [number, number] = [-69.9374, 18.4712];
const METRES_PER_DEGREE_LAT = 111_320;
const SUB_CELL_RADIUS_M = 66;

function toLonLat(dxMetres: number, dyMetres: number): [number, number] {
  const lat = CENTER[1] + dyMetres / METRES_PER_DEGREE_LAT;
  const lon =
    CENTER[0] + dxMetres / (METRES_PER_DEGREE_LAT * Math.cos((CENTER[1] * Math.PI) / 180));
  return [lon, lat];
}

function hexagon(cx: number, cy: number, radius: number, rotationDeg: number): ZoneGeometry {
  const ring: number[][] = [];
  for (let k = 0; k < 6; k += 1) {
    const a = ((rotationDeg + 60 * k) * Math.PI) / 180;
    ring.push(toLonLat(cx + radius * Math.cos(a), cy + radius * Math.sin(a)));
  }
  ring.push(ring[0] ?? []);
  return { type: 'Polygon', coordinates: [ring] };
}

export function zoneFixture(cellMask: number): {
  geometry: ZoneGeometry;
  subCells: SubCell[];
  center: number[];
} {
  const d = Math.sqrt(3) * SUB_CELL_RADIUS_M;
  const centres: [number, number][] = [[0, 0]];
  for (const angle of [90, 30, -30, -90, -150, 150]) {
    const a = (angle * Math.PI) / 180;
    centres.push([d * Math.cos(a), d * Math.sin(a)]);
  }
  return {
    geometry: hexagon(0, 0, SUB_CELL_RADIUS_M * Math.sqrt(7), 30),
    subCells: centres.map(([x, y], position) => ({
      position,
      geometry: hexagon(x, y, SUB_CELL_RADIUS_M, 0),
      isVisited: (cellMask & (1 << position)) !== 0,
    })),
    center: [...CENTER],
  };
}
