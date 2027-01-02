import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import { BackHandler, StyleSheet } from 'react-native';

import type { ZoneStatus } from '@/api';
import { darkColors, layout, lightColors, type ColorPalette } from '@/theme';
import * as useThemeModule from '@/theme/useTheme';

import { ZoneLegend } from './ZoneLegend';
import { zoneFill, zoneLine } from './zoneMapStyle';

jest.mock('@expo/vector-icons', () => {
  const mockReact = jest.requireActual<typeof import('react')>('react');
  const rn = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Ionicons: (props: Record<string, unknown>) => mockReact.createElement(rn.View, props),
  };
});

const LABELS: Record<ZoneStatus, string> = {
  free: 'Libre',
  in_progress: 'En progreso',
  conquered: 'Conquistada por ti',
  owned_by_me: 'La dominas',
  owned_by_other: 'La domina otra persona',
};

let pressBack: (() => boolean | null | undefined) | null = null;

describe('P-07 map legend (CTZ-54)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    pressBack = null;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      pressBack = handler;
      return {
        remove: () => {
          pressBack = null;
        },
      };
    });
  });

  it('opens from a labelled 44 x 44 button and names the five states', () => {
    render(<ZoneLegend isFocused />);
    expect(screen.queryByTestId('map-legend')).toBeNull();

    const button = screen.getByLabelText('Ver leyenda del mapa');
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({
      width: layout.minTouchTargetSize,
      height: layout.minTouchTargetSize,
    });
    expect(button.props.accessibilityState).toMatchObject({ expanded: false });
    fireEvent.press(button);

    expect(screen.getByText('Leyenda')).toBeTruthy();
    for (const [status, label] of Object.entries(LABELS)) {
      const row = within(screen.getByTestId(`map-legend-row-${status}`));
      expect(row.getByText(label)).toBeTruthy();
      expect(row.getByTestId(`map-legend-sample-${status}`)).toBeTruthy();
    }
    expect(screen.getByTestId('map-legend-button').props.accessibilityState).toMatchObject({
      expanded: true,
    });
  });

  it('closes with its button, with the legend button and with the back button of Android', () => {
    render(<ZoneLegend isFocused />);

    fireEvent.press(screen.getByTestId('map-legend-button'));
    fireEvent.press(screen.getByLabelText('Cerrar leyenda'));
    expect(screen.queryByTestId('map-legend')).toBeNull();

    fireEvent.press(screen.getByTestId('map-legend-button'));
    fireEvent.press(screen.getByTestId('map-legend-button'));
    expect(screen.queryByTestId('map-legend')).toBeNull();

    fireEvent.press(screen.getByTestId('map-legend-button'));
    let handled: boolean | null | undefined;
    act(() => {
      handled = pressBack?.();
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId('map-legend')).toBeNull();
  });

  it('leaves the back button alone while closed or on another screen', () => {
    const view = render(<ZoneLegend isFocused />);
    expect(pressBack).toBeNull();
    fireEvent.press(screen.getByTestId('map-legend-button'));
    expect(pressBack).not.toBeNull();

    view.rerender(<ZoneLegend isFocused={false} />);
    expect(pressBack).toBeNull();
  });

  it.each([
    ['dark', darkColors],
    ['light', lightColors],
  ] as const)('tells every state apart without relying on color (%s)', (scheme, colors) => {
    jest.spyOn(useThemeModule, 'useTheme').mockReturnValue({ scheme, colors } as never);
    render(<ZoneLegend isFocused />);
    fireEvent.press(screen.getByTestId('map-legend-button'));

    const shapes = (status: ZoneStatus) => {
      const drawn = JSON.stringify(screen.toJSON());
      const from = drawn.indexOf(`"map-legend-sample-${status}"`);
      const to = drawn.indexOf('"map-legend-sample-', from + 1);
      const sample = drawn.slice(from, to === -1 ? undefined : to);
      const count = (name: string) => sample.split(`"type":"${name}"`).length - 1;
      return { patterns: count('RNSVGPattern'), circles: count('RNSVGCircle') };
    };
    expect(shapes('conquered')).toEqual({ patterns: 1, circles: 1 });
    expect(shapes('owned_by_other')).toEqual({ patterns: 1, circles: 0 });
    expect(shapes('owned_by_me')).toEqual({ patterns: 0, circles: 1 });
    expect(shapes('free')).toEqual({ patterns: 0, circles: 0 });
  });
});

describe('zone measures shared by the map and its legend (D-69)', () => {
  it.each([
    ['free', 1.2, 0.6, 0.08],
    ['in_progress', 2.6, 0.9, 0.85],
    ['conquered', 2.6, 0.9, 0.24],
    ['owned_by_me', 3, 1, 0.3],
    ['owned_by_other', 2.6, 0.9, 0.22],
  ] as const)('%s', (status, width, lineOpacity, fillOpacity) => {
    const palette: ColorPalette = darkColors;
    expect(zoneLine(status, palette)).toMatchObject({ width, opacity: lineOpacity });
    expect(zoneFill(status, palette).opacity).toBe(fillOpacity);
  });
});
