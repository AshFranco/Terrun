import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { BackHandler, StyleSheet } from 'react-native';

import type { ZoneStatus } from '@/api';
import { darkColors, layout, lightColors } from '@/theme';
import * as useThemeModule from '@/theme/useTheme';

import { MapLegend, MapLegendButton, ZoneSwatch } from './index';
import { zoneFill, zoneLine } from './zoneMapStyle';

describe('MapLegend (CTZ-54, RF-19)', () => {
  it('names the five states in order, each with its drawing', () => {
    render(<MapLegend onClose={jest.fn()} />);

    const labels = [
      'Libre',
      'En progreso',
      'Conquistada por ti',
      'La dominas',
      'La domina otra persona',
    ];
    for (const label of labels) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    for (const status of [
      'free',
      'in_progress',
      'conquered',
      'owned_by_me',
      'owned_by_other',
    ] as const) {
      expect(screen.getByTestId(`zone-swatch-${status}`)).toBeTruthy();
    }
  });

  it('closes with the button and with the Android back button, and then stops listening', () => {
    const remove = jest.fn();
    let onBack: (() => boolean | null | undefined) | undefined;
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
      onBack = handler;
      return { remove };
    });
    const onClose = jest.fn();
    const view = render(<MapLegend onClose={onClose} />);

    fireEvent.press(screen.getByLabelText('Cerrar leyenda'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onBack?.()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(2);

    view.unmount();
    expect(remove).toHaveBeenCalled();
    listen.mockRestore();
  });

  it('says what the button does in each state', () => {
    const view = render(<MapLegendButton isOpen={false} onPress={jest.fn()} />);
    expect(
      StyleSheet.flatten(screen.getByLabelText('Ver leyenda del mapa').props.style),
    ).toMatchObject({ width: layout.minTouchTargetSize, height: layout.minTouchTargetSize });
    view.rerender(<MapLegendButton isOpen onPress={jest.fn()} />);
    expect(screen.getByLabelText('Cerrar leyenda')).toBeTruthy();
  });

  it('draws each state with the map color', () => {
    const colorOf = (status: React.ComponentProps<typeof ZoneSwatch>['status']) => {
      const view = render(<ZoneSwatch status={status} />);
      const json = JSON.stringify(view.toJSON());
      view.unmount();
      return json;
    };
    // react-native-svg turns colors into ARGB integers.
    const argb = (hex: string) => String(parseInt(`ff${hex.slice(1)}`, 16));
    expect(colorOf('free')).toContain(argb(darkColors.territory.free));
    expect(colorOf('in_progress')).toContain(argb(darkColors.territory.progress));
    expect(colorOf('conquered')).toContain(argb(darkColors.territory.own));
    expect(colorOf('owned_by_me')).toContain(argb(darkColors.territory.own));
    expect(colorOf('owned_by_other')).toContain(argb(darkColors.territory.other));
  });

  it.each([
    ['dark', darkColors],
    ['light', lightColors],
  ] as const)('tells every state apart without relying on color (%s)', (scheme, colors) => {
    const theme = jest
      .spyOn(useThemeModule, 'useTheme')
      .mockReturnValue({ scheme, colors } as never);
    const shapes = (status: ZoneStatus) => {
      const view = render(<ZoneSwatch status={status} />);
      const drawn = JSON.stringify(view.toJSON());
      view.unmount();
      const count = (name: string) => drawn.split(`"type":"${name}"`).length - 1;
      return { circles: count('RNSVGCircle'), lines: count('RNSVGLine') };
    };
    expect(shapes('free')).toEqual({ circles: 0, lines: 0 });
    expect(shapes('conquered')).toEqual({ circles: 9, lines: 0 });
    expect(shapes('owned_by_me')).toEqual({ circles: 1, lines: 2 });
    expect(shapes('owned_by_other')).toEqual({ circles: 0, lines: 7 });
    theme.mockRestore();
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
    expect(zoneLine(status, darkColors)).toMatchObject({ width, opacity: lineOpacity });
    expect(zoneFill(status, darkColors).opacity).toBe(fillOpacity);
  });
});
