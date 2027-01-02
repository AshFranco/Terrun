import { fitRoute } from './routeGeometry';

const PICTURE = { width: 320, height: 150, padding: 20 };

describe('fitRoute', () => {
  it('centers the route and keeps every point inside the padding', () => {
    const { center, zoom, points } = fitRoute(
      {
        coordinates: [
          [-69.922, 18.468],
          [-69.915, 18.477],
          [-69.918, 18.471],
        ],
        bounds: [-69.922, 18.468, -69.915, 18.477],
      },
      PICTURE,
    );

    expect(center[0]).toBeCloseTo(-69.9185, 4);
    expect(center[1]).toBeCloseTo(18.4725, 3);
    expect(zoom).toBeGreaterThan(12);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(PICTURE.padding - 0.01);
      expect(x).toBeLessThanOrEqual(PICTURE.width - PICTURE.padding + 0.01);
      expect(y).toBeGreaterThanOrEqual(PICTURE.padding - 0.01);
      expect(y).toBeLessThanOrEqual(PICTURE.height - PICTURE.padding + 0.01);
    }
    // North is up and the east is on the right
    expect(points[1]![1]).toBeLessThan(points[0]![1]);
    expect(points[1]![0]).toBeGreaterThan(points[0]![0]);
  });
});
