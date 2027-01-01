import type { ZoneFeature, ZoneStatus } from '@/api';

import { getH3 } from './h3Client';
import { REVEAL_WAVES, buildZoneShapes, revealWave } from './index';

const { cellToBoundary, gridDisk, latLngToCell } = getH3();

/** Centro Olímpico Juan Pablo Duarte, Santo Domingo. */
const CENTER = latLngToCell(18.4725, -69.9185, 9);
const DISK = gridDisk(CENTER, 1);
const FAR = latLngToCell(18.49, -69.94, 9);

function zone(h3: string, status: ZoneStatus, more: Partial<ZoneFeature['properties']> = {}) {
  return {
    type: 'Feature' as const,
    geometry: { type: 'Polygon' as const, coordinates: [cellToBoundary(h3, true)] },
    properties: {
      h3,
      status,
      myProgress: 0,
      isConquered: false,
      owner: null,
      pointsExpireOn: null,
      ...more,
    },
  } satisfies ZoneFeature;
}

const shapesOf = (features: ZoneFeature[], options?: Parameters<typeof buildZoneShapes>[1]) =>
  buildZoneShapes({ type: 'FeatureCollection', features }, options);

describe('buildZoneShapes', () => {
  it('draws neighbors in the same state as one figure, with one badge for the group', () => {
    const { joined, badges, innerBorders } = shapesOf([
      ...DISK.map((h3) => zone(h3, 'owned_by_me')),
      zone(FAR, 'owned_by_me'),
    ]);

    expect(joined.features).toHaveLength(2);
    // The seven zones share one outline of 18 sides.
    expect(joined.features[0]!.geometry.coordinates).toHaveLength(1);
    expect(joined.features[0]!.geometry.coordinates[0]![0]).toHaveLength(19);
    expect(badges.features).toHaveLength(8);
    expect(badges.features.filter((badge) => badge.properties.isLead)).toHaveLength(2);
    expect(innerBorders.features).toHaveLength(8);
  });

  it('does not join neighbors in different states', () => {
    const { joined } = shapesOf([zone(DISK[0]!, 'owned_by_me'), zone(DISK[1]!, 'conquered')]);
    expect(joined.features.map((feature) => feature.properties.state).sort()).toEqual([
      'conquered',
      'owned_by_me',
    ]);
  });

  it('separates my zones at risk, which only the server decides', () => {
    const features = [zone(DISK[0]!, 'owned_by_me'), zone(DISK[1]!, 'owned_by_me')];
    const { joined, badges } = shapesOf(features, { atRisk: new Set([DISK[1]!]) });
    expect(joined.features.map((feature) => feature.properties.state)).toEqual([
      'owned_by_me',
      'at_risk',
    ]);
    expect(badges.features.map((badge) => badge.properties.state)).toEqual([
      'owned_by_me',
      'at_risk',
    ]);
  });

  it('marks the zones of someone else that I also conquered', () => {
    const { innerBorders } = shapesOf([
      zone(DISK[0]!, 'owned_by_other', { isConquered: true }),
      zone(DISK[1]!, 'owned_by_other'),
    ]);
    expect(innerBorders.features.map((feature) => feature.properties.kind)).toEqual([
      'conquered_by_me',
    ]);
  });

  it('draws the ring of a zone in progress with the goal of the settings', () => {
    const parts = (conquestThreshold?: number, myProgress = 3) =>
      shapesOf([zone(CENTER, 'in_progress', { myProgress })], {
        conquestThreshold,
      }).progressRing.features.map((feature) => feature.properties.part);

    expect(parts(5)).toEqual(['track', 'done', 'goal']);
    expect(parts(undefined)).toEqual(['track', 'done']);
    expect(parts(5, 0)).toEqual(['track', 'goal']);
  });

  it('puts the goal mark at its part of the turn', () => {
    const [lng, lat] = [-69.9185, 18.4725];
    const goalOf = (conquestThreshold: number) => {
      const ring = shapesOf([zone(CENTER, 'in_progress', { myProgress: 1 })], {
        conquestThreshold,
      }).progressRing.features;
      const center = ring[0]!.geometry.coordinates.reduce(
        (sum, point) => [sum[0]! + point[0]!, sum[1]! + point[1]!],
        [0, 0],
      );
      const count = ring[0]!.geometry.coordinates.length;
      const mark = ring.at(-1)!.geometry.coordinates[0]!;
      return [mark[0]! - center[0]! / count, mark[1]! - center[1]! / count] as const;
    };
    expect(lng).toBeLessThan(0);
    expect(lat).toBeGreaterThan(0);
    // 1 of 7 cells: up and to the right. 5 of 7: to the left and a little down.
    expect(goalOf(1)[0]).toBeGreaterThan(0);
    expect(goalOf(1)[1]).toBeGreaterThan(0);
    expect(goalOf(5)[0]).toBeLessThan(0);
    expect(goalOf(5)[1]).toBeLessThan(0);
  });

  it('ignores free zones, repeated ones and answers it cannot draw', () => {
    const broken = zone(DISK[2]!, 'owned_by_me');
    const { joined, badges } = shapesOf([
      zone(DISK[0]!, 'free'),
      zone(DISK[1]!, 'owned_by_me'),
      zone(DISK[1]!, 'owned_by_me'),
      zone('not-a-zone', 'owned_by_me'),
      zone('890000000000000', 'owned_by_me'),
      { ...broken, geometry: { ...broken.geometry, coordinates: [] } },
    ]);
    expect(joined.features).toHaveLength(1);
    expect(badges.features).toHaveLength(1);
    expect(buildZoneShapes(undefined).joined.features).toHaveLength(0);
  });
});

describe('revealWave', () => {
  const bounds: [number, number, number, number] = [-70, 18, -69, 19];

  it('goes from the center of the screen to the edge', () => {
    expect(revealWave([-69.5, 18.5], bounds)).toBe(0);
    expect(revealWave([-69.5, 18.62], bounds)).toBeGreaterThan(0);
    expect(revealWave([-69, 19], bounds)).toBe(REVEAL_WAVES - 1);
  });

  it('shows everything at once without an area or with an empty one', () => {
    expect(revealWave([-69, 19], null)).toBe(0);
    expect(revealWave([-69, 19], [-70, 18, -70, 18])).toBe(0);
  });
});
