const EARTH_RADIUS_M = 6_371_008.8;
const CIRCLE_STEPS = 48;
const DEGREES_PER_RADIAN = 180 / Math.PI;

/** Closed ring of a circle on the map, precise enough for the 100–1000 m of a privacy zone. */
export function circlePolygon(center: readonly [number, number], radiusM: number) {
  const [lon, lat] = center;
  const deltaLat = (radiusM / EARTH_RADIUS_M) * DEGREES_PER_RADIAN;
  const deltaLon = deltaLat / Math.cos(lat / DEGREES_PER_RADIAN);
  const ring = Array.from({ length: CIRCLE_STEPS + 1 }, (_, step) => {
    const angle = ((step % CIRCLE_STEPS) / CIRCLE_STEPS) * 2 * Math.PI;
    return [lon + deltaLon * Math.cos(angle), lat + deltaLat * Math.sin(angle)];
  });
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] },
  };
}
