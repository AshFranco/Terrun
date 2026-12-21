import { outerRing, type SubCell } from './zoneGeometry';

/**
 * Layout of the 7-cell progress component (P-13, CTZ-44; manual p. 24).
 *
 * The component draws regular, pointy-top cells in rows of 2/3/2 instead of the raw H3 geometry.
 * The API says which positions are visited (`isVisited`, position 0 = the centre, LLD §3.3) but
 * not the order in which they were run, so the component shows the set of visited cells, never a
 * sequence. Positions 1–6 do not follow a fixed compass order in H3, so each child cell goes to the
 * ring slot whose direction is closest to the direction of its own centre from the zone centre.
 * That way the drawn mask matches the API mask and the cells keep their real arrangement.
 */

/** Index of the slot in the middle of the component. Slots 1–6 form the ring. */
export const CENTRE_SLOT = 0;

/**
 * Direction of each ring slot, in degrees, in screen coordinates (x right, y down).
 * Pointy-top hexagons have their neighbours at 0°, 60°, …, 300°, which gives rows of 2/3/2.
 */
const RING_SLOT_ANGLES = [0, 60, 120, 180, 240, 300] as const;

export type ProgressSlot = {
  /** 0 = centre, 1–6 = ring slots in the order of `RING_SLOT_ANGLES`. */
  slot: number;
  position: number;
  isVisited: boolean;
};

function angleDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Centre of a sub-cell, flattened like the zone drawing (longitudes scaled by cos(latitude)). */
function localCentre(cell: SubCell, kx: number): { x: number; y: number } | null {
  const ring = outerRing(cell.geometry);
  if (ring.length === 0) {
    return null;
  }
  const sum = ring.reduce((acc, [lon, lat]) => ({ x: acc.x + lon * kx, y: acc.y - lat }), {
    x: 0,
    y: 0,
  });
  return { x: sum.x / ring.length, y: sum.y / ring.length };
}

/**
 * Gives every sub-cell a slot of the component. Position 0 always takes the centre slot. The ring
 * cells keep their circular order and the whole ring is turned to the rotation with the smallest
 * total angular error, so every cell lands on its closest slot and no two cells share one.
 * Without usable geometry the ring cells fall back to slots 1–6 in position order.
 */
export function layoutProgressSlots(subCells: SubCell[], center: number[]): ProgressSlot[] {
  const [, lat0 = 0] = center;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const sorted = [...subCells].sort((a, b) => a.position - b.position);
  const centreCell = sorted.find((cell) => cell.position === 0);
  const ring = sorted.filter((cell) => cell.position !== 0);

  const result: ProgressSlot[] = centreCell
    ? [{ slot: CENTRE_SLOT, position: 0, isVisited: centreCell.isVisited }]
    : [];

  const zoneCentre = centreCell ? localCentre(centreCell, kx) : null;
  const angles = ring.map((cell) => {
    const c = localCentre(cell, kx);
    if (!zoneCentre || !c) {
      return null;
    }
    const deg = (Math.atan2(c.y - zoneCentre.y, c.x - zoneCentre.x) * 180) / Math.PI;
    return (deg + 360) % 360;
  });

  const usable = ring.length === RING_SLOT_ANGLES.length && angles.every((a) => a !== null);
  if (!usable) {
    ring.forEach((cell, i) =>
      result.push({ slot: i + 1, position: cell.position, isVisited: cell.isVisited }),
    );
    return result;
  }

  const byAngle = ring
    .map((cell, i) => ({ cell, angle: angles[i] as number }))
    .sort((a, b) => a.angle - b.angle);
  const slotCount = RING_SLOT_ANGLES.length;
  let bestShift = 0;
  let bestError = Number.POSITIVE_INFINITY;
  for (let shift = 0; shift < slotCount; shift += 1) {
    const error = byAngle.reduce(
      (sum, item, i) =>
        sum + angleDistance(item.angle, RING_SLOT_ANGLES[(i + shift) % slotCount] ?? 0),
      0,
    );
    if (error < bestError) {
      bestError = error;
      bestShift = shift;
    }
  }
  byAngle.forEach((item, i) =>
    result.push({
      slot: ((i + bestShift) % slotCount) + 1,
      position: item.cell.position,
      isVisited: item.cell.isVisited,
    }),
  );
  return result.sort((a, b) => a.slot - b.slot);
}

/** Centre of each slot for a cell spacing of `radius` (centre-to-vertex of the slot hexagon). */
export function slotCentre(slot: number, radius: number): { x: number; y: number } {
  if (slot === CENTRE_SLOT) {
    return { x: 0, y: 0 };
  }
  const angle = ((RING_SLOT_ANGLES[slot - 1] ?? 0) * Math.PI) / 180;
  const distance = Math.sqrt(3) * radius;
  return { x: distance * Math.cos(angle), y: distance * Math.sin(angle) };
}

/** Pointy-top hexagon around (`cx`, `cy`). */
export function pointyHexagon(cx: number, cy: number, r: number): { x: number; y: number }[] {
  return Array.from({ length: 6 }, (_, k) => {
    const a = ((60 * k - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}
