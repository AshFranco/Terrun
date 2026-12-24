import type { PublicSettings } from '@/api';

import { AUTO_PAUSE_FALLBACK } from './autoPauseFallback';
import { resolveAutoPauseSettings } from './autoPauseSettings';

function makeSettings(activity: Partial<PublicSettings['activity']> = {}): PublicSettings {
  return {
    territory: { zoneResolution: 9, conquestThreshold: 5, ownershipWindowDays: 30 },
    activity: {
      maxPoints: 30_000,
      maxDurationH: 12,
      autoPauseSpeedMps: 0.8,
      autoPauseDelayS: 15,
      autoResumeSpeedMps: 1.4,
      ...activity,
    },
    xp: { levelCurve: { base: 100, exponent: 1.5 } },
    privacy: { routeTrimM: 200 },
  } as PublicSettings;
}

describe('resolveAutoPauseSettings (CTZ-33)', () => {
  it('uses the server values when they are valid', () => {
    expect(resolveAutoPauseSettings(makeSettings(), true)).toEqual({
      isEnabled: true,
      pauseSpeedMps: 0.8,
      pauseDelayS: 15,
      resumeSpeedMps: 1.4,
    });
  });

  it('uses the fallback for the three values when there are no settings', () => {
    expect(resolveAutoPauseSettings(undefined, true)).toEqual({
      isEnabled: true,
      ...AUTO_PAUSE_FALLBACK,
    });
  });

  it('keeps the runner preference, whatever the server says', () => {
    expect(resolveAutoPauseSettings(makeSettings(), false).isEnabled).toBe(false);
    expect(resolveAutoPauseSettings(undefined, false).isEnabled).toBe(false);
  });

  it.each([
    ['NaN', Number.NaN],
    ['zero', 0],
    ['negative', -1],
    ['infinite', Number.POSITIVE_INFINITY],
    ['missing', undefined],
  ])('falls back only for the value that is %s', (_label, bad) => {
    const settings = makeSettings({ autoPauseSpeedMps: bad as number });
    expect(resolveAutoPauseSettings(settings, true)).toEqual({
      isEnabled: true,
      pauseSpeedMps: AUTO_PAUSE_FALLBACK.pauseSpeedMps,
      pauseDelayS: 15,
      resumeSpeedMps: 1.4,
    });
  });

  it('falls back for each invalid value on its own', () => {
    const settings = makeSettings({ autoPauseDelayS: 0, autoResumeSpeedMps: Number.NaN });
    expect(resolveAutoPauseSettings(settings, true)).toEqual({
      isEnabled: true,
      pauseSpeedMps: 0.8,
      pauseDelayS: AUTO_PAUSE_FALLBACK.pauseDelayS,
      resumeSpeedMps: AUTO_PAUSE_FALLBACK.resumeSpeedMps,
    });
  });
});
