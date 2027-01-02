import { render, screen } from '@testing-library/react-native';
import React from 'react';

import type { XpReason } from '@/api';

import {
  computeLevelProgress,
  formatSignedXp,
  formatXpReasonLabel,
  XpProgressBar,
} from './XpProgressBar';

describe('CTZ-57 XP progress calculations and XpProgressBar', () => {
  it('computes 0% progress at exact level boundary (MT-17) and exact mid-level percentage', () => {
    expect(
      computeLevelProgress({
        level: 2,
        totalXp: 100,
        currentLevelXp: 100,
        nextLevelXp: 283,
      }),
    ).toEqual({
      inLevelXp: 0,
      levelSpanXp: 183,
      remainingXp: 183,
      progressRatio: 0,
      progressPercent: 0,
      nextLevel: 3,
    });

    expect(
      computeLevelProgress({
        level: 4,
        totalXp: 1450,
        currentLevelXp: 1200,
        nextLevelXp: 1700,
      }),
    ).toEqual({
      inLevelXp: 250,
      levelSpanXp: 500,
      remainingXp: 250,
      progressRatio: 0.5,
      progressPercent: 50,
      nextLevel: 5,
    });
  });

  it('defensively clamps malformed or out-of-range XP bounds without NaN', () => {
    expect(
      computeLevelProgress({
        level: 0,
        totalXp: -10,
        currentLevelXp: 100,
        nextLevelXp: 100,
      }),
    ).toEqual({
      inLevelXp: 0,
      levelSpanXp: 0,
      remainingXp: 110,
      progressRatio: 0,
      progressPercent: 0,
      nextLevel: 2,
    });

    expect(
      computeLevelProgress({
        level: 3,
        totalXp: 999,
        currentLevelXp: 283,
        nextLevelXp: 520,
      }),
    ).toMatchObject({
      inLevelXp: 237,
      remainingXp: 0,
      progressRatio: 1,
      progressPercent: 100,
    });
  });

  it('translates every XpReason to Spanish and formats signed XP deltas', () => {
    const allReasons: XpReason[] = [
      'distance',
      'conquest',
      'ownership',
      'steal',
      'achievement',
      'challenge',
      'adjustment',
    ];
    for (const reason of allReasons) {
      const label = formatXpReasonLabel(reason);
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toBe(reason);
    }

    expect(formatSignedXp(50)).toBe('+50 XP');
    expect(formatSignedXp(0)).toBe('0 XP');
    expect(formatSignedXp(-50)).toBe('-50 XP');
  });

  it('renders accessible progress bar with the XP of one activity (P-09)', () => {
    const view = render(
      <XpProgressBar
        level={4}
        totalXp={1450}
        currentLevelXp={1200}
        nextLevelXp={1700}
        xpEarned={85}
        testID="summary-xp"
      />,
    );

    expect(screen.getByTestId('summary-xp-level')).toHaveTextContent('Nivel 4');
    expect(screen.getByTestId('summary-xp-fraction')).toHaveTextContent('250 / 500 XP');
    expect(screen.getByTestId('summary-xp-remaining')).toHaveTextContent(
      'Faltan 250 XP para nivel 5',
    );
    expect(screen.getByTestId('summary-xp-earned-badge')).toHaveTextContent(
      '+85 XP en esta actividad',
    );
    expect(screen.getByTestId('summary-xp-track').props.accessibilityRole).toBe('progressbar');
    expect(screen.getByTestId('summary-xp-track').props.accessibilityValue).toEqual({
      min: 1200,
      max: 1700,
      now: 1450,
    });

    view.rerender(
      <XpProgressBar
        level={4}
        totalXp={1450}
        currentLevelXp={1200}
        nextLevelXp={1700}
        xpEarned={0}
        testID="summary-xp"
      />,
    );
    expect(screen.getByTestId('summary-xp-earned-badge')).toHaveTextContent(
      'Esta actividad no sumó XP',
    );
  });
});
