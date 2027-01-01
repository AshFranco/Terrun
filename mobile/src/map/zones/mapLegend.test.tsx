import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { darkColors } from '@/theme';

import { MapLegend, MapLegendButton, ZoneSwatch, type ZoneSwatchState } from './index';

describe('MapLegend (CTZ-54, RF-19)', () => {
  it('explains every state of the map, each with its drawing', () => {
    render(<MapLegend isOpen onClose={jest.fn()} conquestThreshold={4} ownershipWindowDays={20} />);

    for (const label of [
      'Libre',
      'En progreso',
      'Conquistada',
      'La dominas',
      'En riesgo',
      'La domina otra persona',
    ]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    for (const state of [
      'free',
      'in_progress',
      'conquered',
      'owned_by_me',
      'at_risk',
      'owned_by_other',
    ]) {
      expect(screen.getByTestId(`zone-swatch-${state}`)).toBeTruthy();
    }
  });

  it('takes the goal and the days from the settings, and gives no number without them', () => {
    const view = render(
      <MapLegend isOpen onClose={jest.fn()} conquestThreshold={4} ownershipWindowDays={20} />,
    );
    expect(
      screen.getByText('El anillo cuenta tus celdas. La marca es la número 4: ahí la conquistas.'),
    ).toBeTruthy();
    expect(screen.getByText('Tienes más puntos que nadie en 20 días.')).toBeTruthy();

    view.rerender(<MapLegend isOpen onClose={jest.fn()} />);
    expect(
      screen.getByText('El anillo cuenta tus celdas. Al llegar a la marca, la conquistas.'),
    ).toBeTruthy();
    expect(screen.getByText('Tienes más puntos que nadie.')).toBeTruthy();
  });

  it('closes with its button and by tapping the map behind it', () => {
    const onClose = jest.fn();
    render(<MapLegend isOpen onClose={onClose} />);
    fireEvent.press(screen.getByTestId('map-legend-close'));
    fireEvent.press(screen.getByTestId('map-legend-scrim', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('has a button that says what it opens', () => {
    const onPress = jest.fn();
    render(<MapLegendButton isOpen={false} onPress={onPress} />);
    fireEvent.press(screen.getByLabelText('Ver leyenda del mapa'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws each state with the map color', () => {
    const colorOf = (state: ZoneSwatchState) => {
      const view = render(<ZoneSwatch state={state} />);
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
    expect(colorOf('at_risk')).toContain(argb(darkColors.territory.own));
    expect(colorOf('owned_by_other')).toContain(argb(darkColors.territory.other));
  });
});
