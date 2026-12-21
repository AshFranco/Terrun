import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { ZoneDrawing } from './ZoneDrawing';
import { zoneFixture } from './zoneFixture';
import type { ZoneStatus } from './zoneDrawingStyle';

// The first render loads the native module shims; on a cold cache (CI) it can take several seconds.
jest.setTimeout(20_000);

function renderZone(cellMask: number, status: ZoneStatus) {
  return render(
    <ZoneDrawing
      zone={{ ...zoneFixture(cellMask), status }}
      size={240}
      accessibilityLabel="3 de 7 sub-celdas visitadas. Estado: en progreso"
      testID="zone-drawing"
    />,
  );
}

describe('ZoneDrawing', () => {
  it('draws the 7 sub-cells and marks exactly the visited ones of the mask', () => {
    renderZone(0b1000101, 'in_progress');

    for (let position = 0; position < 7; position += 1) {
      expect(screen.getByTestId(`sub-cell-${position}`)).toBeTruthy();
    }
    const marked = [0, 1, 2, 3, 4, 5, 6].filter(
      (position) => screen.queryByTestId(`sub-cell-mark-${position}`) !== null,
    );
    expect(marked).toEqual([0, 2, 6]);
  });

  it('is a single image for screen readers', () => {
    renderZone(0b0000111, 'in_progress');

    const drawing = screen.getByTestId('zone-drawing');
    expect(drawing.props.accessibilityRole).toBe('image');
    expect(drawing.props.accessibilityLabel).toBe(
      '3 de 7 sub-celdas visitadas. Estado: en progreso',
    );
  });

  it('adds the conquest dots only when I conquered the zone and nobody owns it (D-62)', () => {
    renderZone(0b0111111, 'conquered');
    expect(screen.getAllByTestId('zone-conquest-dot')).toHaveLength(12);
    expect(screen.queryByTestId('zone-inner-outline')).toBeNull();
    expect(screen.queryByTestId('zone-owner-clock')).toBeNull();
  });

  it('draws a double border and a clock when I own the zone, without dots (D-62)', () => {
    renderZone(0b0111111, 'owned_by_me');
    expect(screen.getByTestId('zone-inner-outline')).toBeTruthy();
    expect(screen.getByTestId('zone-owner-clock')).toBeTruthy();
    expect(screen.queryAllByTestId('zone-conquest-dot')).toHaveLength(0);
  });

  it("draws neither dots, double border nor clock on someone else's zone", () => {
    renderZone(0b0111111, 'owned_by_other');
    expect(screen.queryAllByTestId('zone-conquest-dot')).toHaveLength(0);
    expect(screen.queryByTestId('zone-inner-outline')).toBeNull();
    expect(screen.queryByTestId('zone-owner-clock')).toBeNull();
  });

  it('draws a free zone with no visited marks', () => {
    renderZone(0, 'free');
    expect(screen.getByTestId('zone-outline')).toBeTruthy();
    expect(screen.queryAllByTestId(/sub-cell-mark-/)).toHaveLength(0);
  });
});
