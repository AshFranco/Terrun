import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { darkColors } from '@/theme';

import { ZoneProgress } from './ZoneProgress';
import { zoneFixture } from './zoneFixture';
import { maskFromSubCells, type SubCell, type ZoneGeometry } from './zoneGeometry';
import { layoutProgressSlots } from './zoneProgressLayout';

// The first render loads the native module shims; on a cold cache (CI) it can take several seconds.
jest.setTimeout(20_000);

/**
 * Sub-cells around [0, 0], where a degree of longitude and of latitude have the same length, so a
 * screen angle (x right, y down) maps straight to `[lon, -lat]`. `ringAngles[i]` is the screen
 * direction of the centre of the cell at position `i + 1`.
 */
function cellsAt(ringAngles: number[], visitedMask = 0): SubCell[] {
  const hexagon = (cx: number, cy: number): ZoneGeometry => {
    const ring: number[][] = [];
    for (let k = 0; k <= 6; k += 1) {
      const a = ((60 * k) % 360) * (Math.PI / 180);
      ring.push([cx + Math.cos(a), -(cy + Math.sin(a))]);
    }
    return { type: 'Polygon', coordinates: [ring] };
  };
  const centres = [
    [0, 0],
    ...ringAngles.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return [Math.sqrt(3) * Math.cos(a), Math.sqrt(3) * Math.sin(a)];
    }),
  ];
  return centres.map(([x = 0, y = 0], position) => ({
    position,
    geometry: hexagon(x, y),
    isVisited: (visitedMask & (1 << position)) !== 0,
  }));
}

function slotOf(
  slots: ReturnType<typeof layoutProgressSlots>,
  position: number,
): number | undefined {
  return slots.find((s) => s.position === position)?.slot;
}

/** react-native-svg turns a colour prop into `{ type: 0, payload: 0xAARRGGBB }`. */
function svgColor(hex: string): { type: number; payload: number } {
  return { type: 0, payload: parseInt(`FF${hex.slice(1)}`, 16) };
}

describe('layoutProgressSlots', () => {
  it('puts position 0 in the centre and every ring cell in the slot closest to its direction', () => {
    // Slots 1–6 point to 0°, 60°, 120°, 180°, 240° and 300°; the cells are 10° off and shuffled.
    const slots = layoutProgressSlots(cellsAt([250, 10, 190, 70, 310, 130]), [0, 0]);

    expect(slotOf(slots, 0)).toBe(0);
    expect(slotOf(slots, 1)).toBe(5);
    expect(slotOf(slots, 2)).toBe(1);
    expect(slotOf(slots, 3)).toBe(4);
    expect(slotOf(slots, 4)).toBe(2);
    expect(slotOf(slots, 5)).toBe(6);
    expect(slotOf(slots, 6)).toBe(3);
  });

  it('keeps the arrangement when the children are turned like in H3 (about 19°)', () => {
    const slots = layoutProgressSlots(cellsAt([19, 79, 139, 199, 259, 319]), [0, 0]);
    expect([1, 2, 3, 4, 5, 6].map((p) => slotOf(slots, p))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('draws the same mask as the API for all 128 masks, one cell per slot (CTZ-44)', () => {
    for (let mask = 0; mask < 128; mask += 1) {
      const cells = zoneFixture(mask).subCells;
      const slots = layoutProgressSlots(cells, zoneFixture(mask).center);

      expect(slots.map((s) => s.slot).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
      const drawnMask = slots.reduce((m, s) => (s.isVisited ? m | (1 << s.position) : m), 0);
      expect(drawnMask).toBe(mask);
      expect(drawnMask).toBe(maskFromSubCells(cells));
    }
  });

  it('falls back to position order when a sub-cell has no geometry', () => {
    const cells = cellsAt([0, 60, 120, 180, 240, 300], 0b0000110).map((cell) =>
      cell.position === 3 ? { ...cell, geometry: { type: 'Polygon', coordinates: [] } } : cell,
    ) as SubCell[];

    const slots = layoutProgressSlots(cells, [0, 0]);

    expect(slots.map((s) => [s.slot, s.position])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 5],
      [6, 6],
    ]);
    expect(slots.filter((s) => s.isVisited).map((s) => s.position)).toEqual([1, 2]);
  });
});

describe('ZoneProgress', () => {
  function renderProgress(mask: number) {
    const zone = zoneFixture(mask);
    return render(
      <ZoneProgress
        subCells={zone.subCells}
        center={zone.center}
        cellRadius={11.5}
        accessibilityLabel="3 de 7 celdas visitadas. Estado: En progreso."
        testID="zone-progress-cells"
      />,
    );
  }

  it('fills exactly the visited cells and leaves the others hollow with the strong border', () => {
    renderProgress(0b1000101);

    const filled = [0, 1, 2, 3, 4, 5, 6].filter(
      (p) =>
        screen.getByTestId(`progress-cell-${p}`).props.fill.payload ===
        svgColor(darkColors.territory.own).payload,
    );
    expect(filled).toEqual([0, 2, 6]);
    const hollow = screen.getByTestId('progress-cell-1').props;
    expect(hollow.fill).toEqual(svgColor(darkColors.background.primary));
    expect(hollow.stroke).toEqual(svgColor(darkColors.border.strong));
  });

  it('is a single, non-interactive image for screen readers', () => {
    renderProgress(0b0000111);

    const progress = screen.getByTestId('zone-progress-cells');
    expect(progress.props.accessible).toBe(true);
    expect(progress.props.accessibilityRole).toBe('image');
    expect(progress.props.accessibilityLabel).toBe('3 de 7 celdas visitadas. Estado: En progreso.');
    expect(progress.props.onPress).toBeUndefined();
  });
});
