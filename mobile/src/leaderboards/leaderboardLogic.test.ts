import { formatWholeNumber } from '@/utils';

import {
  INITIAL_LEADERBOARD_SELECTION,
  isMetricAllowed,
  isPodiumRank,
  selectMetric,
  selectNeighborhood,
  selectPeriod,
  selectScope,
  shouldShowMyPositionBar,
  toLeaderboardRequest,
} from './leaderboardSelection';
import { formatLeaderboardValue, formatPeriodRange } from './leaderboardText';

const NACO = '6f1c0000-0000-5000-8000-000000000001';
const ME = '01937c6a-4444-7000-8000-000000000005';

describe('P-23 selection rules (CTZ-45)', () => {
  it('starts on the server defaults: global, zones owned, this week', () => {
    expect(toLeaderboardRequest(INITIAL_LEADERBOARD_SELECTION)).toEqual({
      scope: 'global',
      ref: null,
      metric: 'zones_owned',
      period: 'week',
    });
  });

  it('allows only the two zone metrics in a neighborhood', () => {
    expect(isMetricAllowed('neighborhood', 'zones_owned')).toBe(true);
    expect(isMetricAllowed('neighborhood', 'zones_conquered')).toBe(true);
    expect(isMetricAllowed('neighborhood', 'distance_m')).toBe(false);
    expect(isMetricAllowed('neighborhood', 'xp')).toBe(false);
    expect(isMetricAllowed('global', 'xp')).toBe(true);
  });

  it.each(['distance_m', 'xp'] as const)(
    'falls back to zones owned when switching to a neighborhood with %s',
    (metric) => {
      const global = selectMetric(INITIAL_LEADERBOARD_SELECTION, metric);
      expect(global.metric).toBe(metric);
      expect(selectScope(global, 'neighborhood').metric).toBe('zones_owned');
    },
  );

  it('keeps zones conquered when switching to a neighborhood', () => {
    const conquered = selectMetric(INITIAL_LEADERBOARD_SELECTION, 'zones_conquered');
    expect(selectScope(conquered, 'neighborhood').metric).toBe('zones_conquered');
  });

  it('ignores a disabled metric while in a neighborhood', () => {
    const hood = selectScope(INITIAL_LEADERBOARD_SELECTION, 'neighborhood');
    expect(selectMetric(hood, 'xp')).toBe(hood);
  });

  it('sends the neighborhood id as ref, and nothing until one is chosen', () => {
    const hood = selectScope(INITIAL_LEADERBOARD_SELECTION, 'neighborhood');
    expect(toLeaderboardRequest(hood)).toBeNull();
    const naco = selectPeriod(selectNeighborhood(hood, NACO), 'month');
    expect(toLeaderboardRequest(naco)).toEqual({
      scope: 'neighborhood',
      ref: NACO,
      metric: 'zones_owned',
      period: 'month',
    });
    expect(toLeaderboardRequest(selectScope(naco, 'global'))?.ref).toBeNull();
  });

  it('gives the hexagon to ranks 1 to 3, ties included', () => {
    expect([1, 1, 3, 4].map(isPodiumRank)).toEqual([true, true, true, false]);
  });

  it('shows the «Tu puesto» bar only when the runner is not in the list', () => {
    const items = [{ rank: 1, runner: { id: 'u-ana', handle: 'ana_corre' }, value: 9 }];
    expect(shouldShowMyPositionBar({ items, me: { rank: 14, value: 7 } }, ME)).toBe(true);
    expect(shouldShowMyPositionBar({ items, me: null }, ME)).toBe(true);
    const withMe = [...items, { rank: 3, runner: { id: ME, handle: 'jorge' }, value: 7 }];
    expect(shouldShowMyPositionBar({ items: withMe, me: { rank: 3, value: 7 } }, ME)).toBe(false);
  });
});

describe('P-23 formatting (CTZ-45)', () => {
  it('writes whole numbers the es-DO way, with a comma for thousands', () => {
    expect(formatWholeNumber(1234567)).toBe('1,234,567');
    expect(formatWholeNumber(12_500)).toBe('12,500');
    expect(formatWholeNumber(999)).toBe('999');
    expect(formatWholeNumber(0)).toBe('0');
    expect(formatWholeNumber(Number.NaN)).toBe('0');
  });

  it('formats each metric value', () => {
    expect(formatLeaderboardValue('zones_owned', 24)).toBe('24 zonas');
    expect(formatLeaderboardValue('zones_conquered', 1)).toBe('1 zona');
    expect(formatLeaderboardValue('distance_m', 412_800)).toBe('412.80 km');
    expect(formatLeaderboardValue('xp', 12_500)).toBe('12,500 XP');
  });

  it('shows the period in the game calendar with an exclusive end', () => {
    // Monday 14 Dec 2026 00:00 AST is 04:00 UTC; the end is the next Monday.
    expect(formatPeriodRange('2026-12-14T04:00:00Z', '2026-12-21T04:00:00Z')).toBe(
      '14 – 20 dic 2026',
    );
    expect(formatPeriodRange('2026-12-01T04:00:00Z', '2027-01-01T04:00:00Z')).toBe(
      '1 – 31 dic 2026',
    );
    expect(formatPeriodRange('2026-11-30T04:00:00Z', '2026-12-07T04:00:00Z')).toBe(
      '30 nov – 6 dic 2026',
    );
    expect(formatPeriodRange('2026-12-28T04:00:00Z', '2027-01-04T04:00:00Z')).toBe(
      '28 dic 2026 – 3 ene 2027',
    );
  });

  it('says «Desde el inicio» without dates', () => {
    expect(formatPeriodRange(null, null)).toBe('Desde el inicio');
  });
});
