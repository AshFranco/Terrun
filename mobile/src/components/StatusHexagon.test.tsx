import { render, screen } from '@testing-library/react-native';
import React from 'react';
import * as ReactNative from 'react-native';
import { Polygon } from 'react-native-svg';

import { colorPalettes, resolveColorScheme } from '@/theme';

import { StatusHexagon, type StatusHexagonVariant } from './StatusHexagon';

function useScheme(scheme: 'dark' | 'light'): void {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
}

function polygonProps(): { stroke: string; fill: string; strokeDasharray?: string } {
  return screen.UNSAFE_getByType(Polygon).props;
}

describe('StatusHexagon', () => {
  it('reads the state and its help as one text, announced when it changes', () => {
    render(
      <StatusHexagon
        variant="autoPaused"
        label="Pausa automática"
        help="Se reanuda sola al moverte."
        testID="status"
      />,
    );

    const status = screen.getByTestId('status');
    expect(status.props.accessibilityLabel).toBe('Pausa automática. Se reanuda sola al moverte.');
    expect(status.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByText('Se reanuda sola al moverte.')).toBeTruthy();
    expect(screen.getByTestId('status-autoPaused')).toBeTruthy();
  });

  // The palette follows `useTheme`, which keeps dark until the shared layouts follow the system.
  it.each(['dark', 'light'] as const)(
    'uses the accent only while searching or recording (system %s)',
    (scheme) => {
      useScheme(scheme);
      const c = colorPalettes[resolveColorScheme(scheme)];
      const accentVariants: StatusHexagonVariant[] = ['searching', 'recording'];
      const neutralVariants: StatusHexagonVariant[] = [
        'idle',
        'paused',
        'autoPaused',
        'locationOff',
      ];

      for (const variant of accentVariants) {
        const { unmount } = render(<StatusHexagon variant={variant} label="x" />);
        expect(polygonProps().stroke).toBe(c.brand.primary);
        unmount();
      }
      for (const variant of neutralVariants) {
        const { unmount } = render(<StatusHexagon variant={variant} label="x" />);
        expect(polygonProps().stroke).not.toBe(c.brand.primary);
        expect(polygonProps().fill).toBe('none');
        unmount();
      }
    },
  );

  it('does not rely on color alone: no run is dashed, recording is filled', () => {
    useScheme('dark');
    const { unmount } = render(<StatusHexagon variant="idle" label="Listo para grabar" />);
    expect(polygonProps().strokeDasharray).toBeDefined();
    unmount();

    render(<StatusHexagon variant="recording" label="Grabando" />);
    expect(polygonProps().strokeDasharray).toBeUndefined();
    expect(polygonProps().fill).toBe(colorPalettes.dark.brand.primary);
  });
});
