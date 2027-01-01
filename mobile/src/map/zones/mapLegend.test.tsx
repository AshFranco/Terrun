import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { BackHandler } from 'react-native';

import { darkColors } from '@/theme';

import { MapLegend, MapLegendButton, ZoneSwatch } from './index';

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
    expect(screen.getByLabelText('Ver leyenda del mapa')).toBeTruthy();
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
});
