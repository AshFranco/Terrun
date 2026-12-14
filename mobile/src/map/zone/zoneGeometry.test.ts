import { colorPalettes } from '@/theme';

import { zoneOutlineStyle } from './zoneDrawingStyle';
import { zoneFixture } from './zoneFixture';
import {
  maskFromSubCells,
  matchesCellMask,
  outerRing,
  projectZone,
  SUB_CELLS_PER_ZONE,
  type ScreenPoint,
} from './zoneGeometry';

const SIZE = 240;
const PADDING = 12;

const distance = (a: ScreenPoint, b: ScreenPoint): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('outerRing', () => {
  it('drops the closing point that repeats the first vertex', () => {
    const ring = outerRing(zoneFixture(0).geometry);
    expect(ring).toHaveLength(6);
  });
});

describe('projectZone', () => {
  const projected = projectZone({ ...zoneFixture(0b0000111) }, SIZE, PADDING);

  it('returns the 7 sub-cells ordered by position, with 6 vertices each', () => {
    expect(projected.subCells.map((c) => c.position)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(projected.subCells.every((c) => c.points.length === 6)).toBe(true);
    expect(projected.subCells).toHaveLength(SUB_CELLS_PER_ZONE);
  });

  it('fits everything inside the square, respecting the padding', () => {
    const points = [...projected.outline, ...projected.subCells.flatMap((c) => c.points)];
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(PADDING - 0.01);
      expect(p.x).toBeLessThanOrEqual(SIZE - PADDING + 0.01);
      expect(p.y).toBeGreaterThanOrEqual(PADDING - 0.01);
      expect(p.y).toBeLessThanOrEqual(SIZE - PADDING + 0.01);
    }
  });

  it('puts the central sub-cell (position 0) in the middle of the drawing', () => {
    const central = projected.subCells[0];
    expect(central?.centre.x).toBeCloseTo(SIZE / 2, 0);
    expect(central?.centre.y).toBeCloseTo(SIZE / 2, 0);
  });

  it('keeps the hexagons regular after correcting longitudes by latitude', () => {
    const central = projected.subCells[0];
    const radii = (central?.points ?? []).map((p) => distance(p, central?.centre ?? p));
    const min = Math.min(...radii);
    const max = Math.max(...radii);
    // Without the cos(latitude) correction the hexagon would be ~5 % wider than tall at 18.5° N.
    expect(max / min).toBeLessThan(1.01);
  });

  it('draws north at the top of the screen', () => {
    const north = projected.subCells[1]; // position 1 is at 90° in the fixture
    const central = projected.subCells[0];
    expect(north?.centre.y ?? 0).toBeLessThan(central?.centre.y ?? 0);
  });

  it('returns nothing to draw for an empty geometry instead of failing', () => {
    const empty = projectZone(
      { geometry: { type: 'Polygon', coordinates: [] }, subCells: [], center: [0, 0] },
      SIZE,
    );
    expect(empty).toEqual({ outline: [], subCells: [] });
  });
});

describe('cell mask', () => {
  it('uses the same bit layout as the backend: bit i is the sub-cell at position i', () => {
    expect(maskFromSubCells(zoneFixture(0b1010001).subCells)).toBe(0b1010001);
    expect(maskFromSubCells(zoneFixture(0).subCells)).toBe(0);
    expect(maskFromSubCells(zoneFixture(127).subCells)).toBe(127);
  });

  it('detects when the drawn sub-cells do not match the API progress mask', () => {
    const { subCells } = zoneFixture(0b0000111);
    expect(matchesCellMask(subCells, 0b0000111)).toBe(true);
    expect(matchesCellMask(subCells, 0b0001111)).toBe(false);
  });
});

describe('zoneOutlineStyle', () => {
  const colors = colorPalettes.dark;

  it('never tells the states apart by color alone (D-52, D-62)', () => {
    expect(zoneOutlineStyle('in_progress', colors).dashed).toBe(true);
    expect(zoneOutlineStyle('conquered', colors).dots).toBe(true);
    expect(zoneOutlineStyle('owned_by_me', colors)).toMatchObject({
      dots: false,
      doubleBorder: true,
      clock: true,
    });
    expect(zoneOutlineStyle('owned_by_other', colors).stripes).toBe(true);
  });

  it('gives each status a different pattern, so two states never look the same', () => {
    const statuses = ['free', 'in_progress', 'conquered', 'owned_by_me', 'owned_by_other'] as const;
    const patterns = statuses.map((status) => {
      const style = zoneOutlineStyle(status, colors);
      return [style.dashed, style.dots, style.doubleBorder, style.clock, style.stripes].join();
    });
    expect(new Set(patterns).size).toBe(statuses.length);
  });

  it('uses the territory colors of the theme', () => {
    expect(zoneOutlineStyle('free', colors).stroke).toBe(colors.territory.free);
    expect(zoneOutlineStyle('owned_by_me', colors).stroke).toBe(colors.territory.own);
    expect(zoneOutlineStyle('owned_by_other', colors).stroke).toBe(colors.territory.other);
    expect(zoneOutlineStyle('in_progress', colors).stroke).toBe(colors.territory.progress);
  });
});
