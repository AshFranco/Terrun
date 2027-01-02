import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { TerritoryZoneList, type TerritoryZoneListProps } from './TerritoryZoneList';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

type Zone = TerritoryZoneListProps['zones'][number];

const zone = (h3: string, cellsVisited: number, isNewConquest = false): Zone => ({
  h3,
  cellMask: 2 ** cellsVisited - 1,
  cellsVisited,
  isNewConquest,
});

const renderList = (zones: Zone[]) => render(<TerritoryZoneList zones={zones} />);

describe('TerritoryZoneList (P-09, CTZ-44)', () => {
  beforeEach(() => mockPush.mockClear());

  it('shows the cells of this run per zone, also in a conquest completed with fewer than 5', () => {
    renderList([zone('895f5e716bbffff', 2, true), zone('895f5e716afffff', 3)]);

    expect(
      screen.getByTestId('activity-summary-zone-895f5e716bbffff').props.accessibilityLabel,
    ).toBe('Conquista nueva. 2 de 7 celdas en esta actividad');
    expect(
      screen.getByTestId('activity-summary-zone-895f5e716afffff').props.accessibilityLabel,
    ).toBe('Zona recorrida. 3 de 7 celdas en esta actividad');
    expect(screen.queryByTestId('activity-summary-zones-toggle')).toBeNull();
  });

  it('opens P-13 of the pressed zone', () => {
    renderList([zone('895f5e716bbffff', 5, true)]);
    fireEvent.press(screen.getByTestId('activity-summary-zone-895f5e716bbffff'));
    expect(mockPush).toHaveBeenCalledWith('/zone/895f5e716bbffff');
  });

  it('lists the new conquests first and, in each group, the zones with more cells first', () => {
    renderList([zone('a', 3), zone('b', 5, true), zone('c', 7), zone('d', 6, true)]);

    expect(
      screen.getAllByTestId(/^activity-summary-zone-[a-d]$/).map((row) => row.props.testID),
    ).toEqual(['d', 'b', 'c', 'a'].map((h3) => `activity-summary-zone-${h3}`));
  });

  it('shows 5 zones and the rest on demand', () => {
    renderList(Array.from({ length: 7 }, (_, index) => zone(`zone-${index}`, 1)));
    const rows = () => screen.getAllByTestId(/^activity-summary-zone-zone-/);

    expect(rows().map((row) => row.props.testID)).toEqual(
      [0, 1, 2, 3, 4].map((index) => `activity-summary-zone-zone-${index}`),
    );
    expect(screen.getByText('Ver las 7 zonas')).toBeTruthy();

    fireEvent.press(screen.getByTestId('activity-summary-zones-toggle'));
    expect(rows()).toHaveLength(7);

    fireEvent.press(screen.getByTestId('activity-summary-zones-toggle'));
    expect(rows()).toHaveLength(5);
  });
});
