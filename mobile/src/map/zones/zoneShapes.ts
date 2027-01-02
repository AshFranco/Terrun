import type { LngLatBounds } from '@maplibre/maplibre-react-native';

import { isValidZoneH3, type ZoneFeature, type ZoneFeatureCollection } from '@/api';
import { SUB_CELLS_PER_ZONE } from '@/map/zone/zoneGeometry';

import { getH3 } from './h3Client';

/**
 * Shapes of the redesigned zone layer: neighboring zones in the same state drawn as one figure,
 * the progress ring, the inner borders and the badges. Everything comes from the API answer; this
 * file only decides how it looks.
 */

/** `at_risk` is a zone of mine that `GET /me/owned-zones` marks with `isAtRisk`. */
export type ZoneShapeState = 'conquered' | 'owned_by_me' | 'at_risk' | 'owned_by_other';

type Position = [number, number];
type ShapeProperties = { state: ZoneShapeState; wave: number };
export type JoinedZonesCollection = GeoJSON.FeatureCollection<
  GeoJSON.MultiPolygon,
  ShapeProperties
>;
export type InnerBordersCollection = GeoJSON.FeatureCollection<
  GeoJSON.Polygon,
  { kind: 'owned' | 'conquered_by_me' }
>;
export type ProgressFillCollection = GeoJSON.FeatureCollection<GeoJSON.Polygon, { h3: string }>;
export type ProgressRingCollection = GeoJSON.FeatureCollection<
  GeoJSON.LineString,
  { part: 'track' | 'done' | 'goal' }
>;
export type ZoneBadgesCollection = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  { state: 'owned_by_me' | 'at_risk'; isLead: boolean }
>;

export type ZoneShapes = {
  joined: JoinedZonesCollection;
  innerBorders: InnerBordersCollection;
  progressFill: ProgressFillCollection;
  progressRing: ProgressRingCollection;
  badges: ZoneBadgesCollection;
};

const INNER_BORDER_SCALE = 0.84;
/** The green fill of a zone in progress grows with each visited cell. */
const PROGRESS_FILL_BASE = 0.28;
const PROGRESS_FILL_PER_CELL = 0.145;
/** Radius of the progress ring as a fraction of the zone radius. */
const RING_RADIUS = 0.17;
const RING_POINTS = 48;
/** The goal mark crosses the ring from inside to outside. */
const GOAL_MARK = { from: 0.72, to: 1.34 } as const;

/** Zones appear in this many steps, from the center of the screen outwards. */
export const REVEAL_WAVES = 8;
/** The API answer covers a wider area than the screen; waves are measured on the visible part. */
const VISIBLE_SHARE = 0.48;

const EMPTY = { type: 'FeatureCollection' as const, features: [] };
export const EMPTY_ZONE_SHAPES: ZoneShapes = {
  joined: EMPTY,
  innerBorders: EMPTY,
  progressFill: EMPTY,
  progressRing: EMPTY,
  badges: EMPTY,
};

/** Step in which a point appears: 0 in the center of the screen, `REVEAL_WAVES - 1` at the edge. */
export function revealWave(point: readonly number[], origin: LngLatBounds | null): number {
  if (!origin) {
    return 0;
  }
  const [west, south, east, north] = origin;
  const halfHeight = ((north - south) / 2) * VISIBLE_SHARE;
  if (!(halfHeight > 0)) {
    return 0;
  }
  const distance = Math.hypot(point[0]! - (west + east) / 2, point[1]! - (south + north) / 2);
  return Math.min(REVEAL_WAVES - 1, Math.floor((distance / halfHeight) * (REVEAL_WAVES - 1)));
}

type Zone = { h3: string; ring: number[][]; center: Position; feature: ZoneFeature };

function shapeState(
  { h3, feature }: Zone,
  atRisk: ReadonlySet<string>,
): ZoneShapeState | 'in_progress' | null {
  switch (feature.properties.status) {
    case 'owned_by_me':
      return atRisk.has(h3) ? 'at_risk' : 'owned_by_me';
    case 'conquered':
    case 'owned_by_other':
    case 'in_progress':
      return feature.properties.status;
    default:
      return null;
  }
}

function readZones(collection: ZoneFeatureCollection): Zone[] {
  const { isValidCell } = getH3();
  const zones = new Map<string, Zone>();
  for (const feature of collection.features ?? []) {
    const rawH3 = feature.properties?.h3;
    const ring = feature.geometry?.coordinates?.[0];
    // h3-js throws with an index that looks right but is not a cell.
    if (!isValidZoneH3(rawH3) || !isValidCell(rawH3) || !ring || ring.length < 4) {
      continue;
    }
    if (zones.has(rawH3.toLowerCase())) {
      continue;
    }
    const corners = ring.slice(0, -1);
    const center: Position = [
      corners.reduce((sum, point) => sum + point[0]!, 0) / corners.length,
      corners.reduce((sum, point) => sum + point[1]!, 0) / corners.length,
    ];
    if (Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      const h3 = rawH3.toLowerCase();
      zones.set(h3, { h3, ring, center, feature });
    }
  }
  return [...zones.values()];
}

function scaled({ ring, center }: Zone, scale: number): GeoJSON.Polygon {
  return {
    type: 'Polygon',
    coordinates: [
      ring.map((point) => [
        center[0] + (point[0]! - center[0]) * scale,
        center[1] + (point[1]! - center[1]) * scale,
      ]),
    ],
  };
}

/** Groups of zones that touch each other and share the state. */
function groupNeighbors(states: ReadonlyMap<string, ZoneShapeState>): string[][] {
  const { gridDisk } = getH3();
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const [start, state] of states) {
    if (seen.has(start)) {
      continue;
    }
    seen.add(start);
    const group = [start];
    for (let index = 0; index < group.length; index += 1) {
      for (const neighbor of gridDisk(group[index]!, 1)) {
        if (!seen.has(neighbor) && states.get(neighbor) === state) {
          seen.add(neighbor);
          group.push(neighbor);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}

/** Zone closest to the middle of its group: the one that carries the badge from afar. */
function leadZone(group: readonly string[], zones: ReadonlyMap<string, Zone>): string {
  const centers = group.map((h3) => zones.get(h3)!.center);
  const lng = centers.reduce((sum, center) => sum + center[0], 0) / centers.length;
  const lat = centers.reduce((sum, center) => sum + center[1], 0) / centers.length;
  let lead = 0;
  centers.forEach((center, index) => {
    const best = centers[lead]!;
    if (Math.hypot(center[0] - lng, center[1] - lat) < Math.hypot(best[0] - lng, best[1] - lat)) {
      lead = index;
    }
  });
  return group[lead]!;
}

function progressRing(
  zone: Zone,
  visitedCells: number,
  conquestThreshold: number | undefined,
): ProgressRingCollection['features'] {
  const { ring, center } = zone;
  const squeeze = Math.cos((center[1] * Math.PI) / 180);
  const radius =
    RING_RADIUS * Math.hypot((ring[0]![0]! - center[0]) * squeeze, ring[0]![1]! - center[1]);
  /** Point at a fraction of the turn, clockwise from the top. */
  const at = (turn: number, scale = 1): Position => {
    const angle = turn * 2 * Math.PI;
    return [
      center[0] + (radius * scale * Math.sin(angle)) / squeeze,
      center[1] + radius * scale * Math.cos(angle),
    ];
  };
  const arc = (turn: number): Position[] => {
    const points = Math.max(1, Math.ceil(RING_POINTS * turn));
    return Array.from({ length: points + 1 }, (_, index) => at((index / points) * turn));
  };
  const line = (part: 'track' | 'done' | 'goal', coordinates: Position[]) => ({
    type: 'Feature' as const,
    geometry: { type: 'LineString' as const, coordinates },
    properties: { part },
  });

  const done = Math.min(1, Math.max(0, visitedCells / SUB_CELLS_PER_ZONE));
  const lines = [line('track', arc(1))];
  if (done > 0) {
    lines.push(line('done', arc(done)));
  }
  // The goal comes from the API settings; until they load the ring has no mark.
  if (conquestThreshold !== undefined) {
    const goal = conquestThreshold / SUB_CELLS_PER_ZONE;
    lines.push(line('goal', [at(goal, GOAL_MARK.from), at(goal, GOAL_MARK.to)]));
  }
  return lines;
}

export type ZoneShapesOptions = {
  atRisk?: ReadonlySet<string>;
  /** `territory.conquestThreshold` from `/settings/public`. */
  conquestThreshold?: number;
  /** Area of the first answer: zones appear from its center. `null` shows them at once. */
  revealFrom?: LngLatBounds | null;
};

const NO_ZONES: ReadonlySet<string> = new Set();

export function buildZoneShapes(
  collection: ZoneFeatureCollection | undefined,
  { atRisk = NO_ZONES, conquestThreshold, revealFrom = null }: ZoneShapesOptions = {},
): ZoneShapes {
  const list = collection ? readZones(collection) : [];
  if (list.length === 0) {
    return EMPTY_ZONE_SHAPES;
  }

  const zones = new Map(list.map((zone) => [zone.h3, zone]));
  const states = new Map<string, ZoneShapeState>();
  const innerBorders: InnerBordersCollection['features'] = [];
  const progressFill: ProgressFillCollection['features'] = [];
  const rings: ProgressRingCollection['features'] = [];

  for (const zone of list) {
    const state = shapeState(zone, atRisk);
    const { myProgress, isConquered } = zone.feature.properties;
    if (state === null) {
      continue;
    }
    if (state === 'in_progress') {
      progressFill.push({
        type: 'Feature',
        geometry: scaled(
          zone,
          Math.min(1, PROGRESS_FILL_BASE + PROGRESS_FILL_PER_CELL * myProgress),
        ),
        properties: { h3: zone.h3 },
      });
      rings.push(...progressRing(zone, myProgress, conquestThreshold));
      continue;
    }
    states.set(zone.h3, state);
    if (state === 'owned_by_me' || (state === 'owned_by_other' && isConquered)) {
      innerBorders.push({
        type: 'Feature',
        geometry: scaled(zone, INNER_BORDER_SCALE),
        properties: { kind: state === 'owned_by_me' ? 'owned' : 'conquered_by_me' },
      });
    }
  }

  const { cellsToMultiPolygon } = getH3();
  const joined: JoinedZonesCollection['features'] = [];
  const badges: ZoneBadgesCollection['features'] = [];
  for (const group of groupNeighbors(states)) {
    const state = states.get(group[0]!)!;
    joined.push({
      type: 'Feature',
      geometry: { type: 'MultiPolygon', coordinates: cellsToMultiPolygon(group, true) },
      properties: {
        state,
        wave: Math.min(...group.map((h3) => revealWave(zones.get(h3)!.center, revealFrom))),
      },
    });
    if (state === 'owned_by_me' || state === 'at_risk') {
      const lead = leadZone(group, zones);
      for (const h3 of group) {
        badges.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: zones.get(h3)!.center },
          properties: { state, isLead: h3 === lead },
        });
      }
    }
  }

  const all = <T extends GeoJSON.Feature>(features: T[]) => ({
    type: 'FeatureCollection' as const,
    features,
  });
  return {
    joined: all(joined),
    innerBorders: all(innerBorders),
    progressFill: all(progressFill),
    progressRing: all(rings),
    badges: all(badges),
  };
}
