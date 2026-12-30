import { render, screen } from '@testing-library/react-native';
import React from 'react';

import ClubsScreen from '../../app/(tabs)/clubs';
import { TabScreenPlaceholder } from './TabScreenPlaceholder';

describe('TabScreenPlaceholder', () => {
  it('renders the localized title and subtitle for the map tab', () => {
    const titleKey = 'screens.map.title' as const;
    const subtitleKey = 'screens.map.subtitle' as const;

    render(<TabScreenPlaceholder titleKey={titleKey} subtitleKey={subtitleKey} />);

    expect(screen.getByText('Mapa de territorio')).toBeTruthy();
    expect(
      screen.getByText('Explora las zonas H3 de tu sector y planifica tu próxima ruta.'),
    ).toBeTruthy();
  });

  // P-08 (record) is no longer a placeholder: see `src/recording/RecordScreen.test.tsx`.
  it('renders the remaining placeholder tab screens with their Spanish titles', () => {
    const screens = [{ component: <ClubsScreen />, expectedTitle: 'Clubes' }];

    for (const item of screens) {
      const { unmount } = render(item.component);
      expect(screen.getByText(item.expectedTitle)).toBeTruthy();
      unmount();
    }
  });
});
