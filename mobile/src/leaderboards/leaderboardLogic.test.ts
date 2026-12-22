import type { PublicSettings } from '@/api';
import { formatWholeNumber } from '@/utils';

import {
  INITIAL_LEADERBOARD_SELECTION,
  isMetricAllowed,
  orderPodium,
  podiumSize,
  selectMetric,
  selectNeighborhood,
  selectPeriod,
  selectScope,
  splitPodium,
  toLeaderboardRequest,
} from './leaderboardSelection';
import { formatLeaderboardValue, formatMetricHelp, formatPeriodRange } from './leaderboardText';

const NACO = '6f1c0000-0000-5000-8000-000000000001';
const TERRITORY = {
  zoneResolution: 9,
  conquestThreshold: 4,
  ownershipWindowDays: 21,
} as PublicSettings['territory'];

const entry = (rank: number, handle: string) => ({ rank, runner: { id: `u-${handle}`, handle } });
const handles = (items: readonly { runner: { handle: string } }[]) =>
  items.map((item) => item.runner.handle);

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

  it('ignores a hidden metric while in a neighborhood', () => {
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

  it('sizes the podium hexagon by rank, so ties share the size', () => {
    expect([1, 1, 3].map(podiumSize)).toEqual(['first', 'first', 'third']);
    expect([1, 2, 2].map(podiumSize)).toEqual(['first', 'second', 'second']);
    expect([1, 2, 3].map(podiumSize)).toEqual(['first', 'second', 'third']);
  });

  it('puts the first three rows on the podium and starts the list at the fourth', () => {
    const items = [1, 1, 3, 4, 5].map((rank, i) => entry(rank, `r${i}`));
    const { podium, rest } = splitPodium(items);
    expect(handles(podium)).toEqual(['r0', 'r1', 'r2']);
    expect(handles(rest)).toEqual(['r3', 'r4']);
    expect(splitPodium(items.slice(0, 2)).rest).toEqual([]);
  });

  it('orders the podium 2-1-3 only when every place is different', () => {
    const distinct = [entry(1, 'ana'), entry(2, 'luis'), entry(3, 'eva')];
    expect(handles(orderPodium(distinct))).toEqual(['luis', 'ana', 'eva']);
    expect(handles(orderPodium(distinct.slice(0, 2)))).toEqual(['luis', 'ana']);
    expect(handles(orderPodium(distinct.slice(0, 1)))).toEqual(['ana']);
    const tie = [entry(1, 'ana'), entry(1, 'luis'), entry(3, 'eva')];
    expect(handles(orderPodium(tie))).toEqual(['ana', 'luis', 'eva']);
    const tieBelow = [entry(1, 'ana'), entry(2, 'luis'), entry(2, 'eva')];
    expect(handles(orderPodium(tieBelow))).toEqual(['ana', 'luis', 'eva']);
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
    expect(formatLeaderboardValue('distance_m', 412_800)).toBe('412.8 km');
    expect(formatLeaderboardValue('xp', 12_500)).toBe('12,500 XP');
  });

  it('shows the period in the game calendar with an exclusive end, without the year', () => {
    // Monday 14 Dec 2026 00:00 AST is 04:00 UTC; the end is the next Monday.
    expect(formatPeriodRange('2026-12-14T04:00:00Z', '2026-12-21T04:00:00Z')).toBe('14–20 dic');
    expect(formatPeriodRange('2026-12-01T04:00:00Z', '2027-01-01T04:00:00Z')).toBe('1–31 dic');
    expect(formatPeriodRange('2026-11-30T04:00:00Z', '2026-12-07T04:00:00Z')).toBe('30 nov–6 dic');
    expect(formatPeriodRange('2026-12-28T04:00:00Z', '2027-01-04T04:00:00Z')).toBe('28 dic–3 ene');
  });

  it('takes the threshold and the window of the zone help texts from the settings', () => {
    expect(formatMetricHelp('zones_conquered', TERRITORY)).toBe(
      'Zonas que conquistaste: recorriste 4 de sus 7 celdas. La conquista no vence.',
    );
    expect(formatMetricHelp('zones_owned', TERRITORY)).toBe(
      'Zonas que dominas: tienes más celdas que nadie en los últimos 21 días.',
    );
    expect(formatMetricHelp('zones_owned', null)).toBeNull();
    expect(formatMetricHelp('zones_conquered', null)).toBeNull();
    expect(formatMetricHelp('distance_m', null)).toBe('Kilómetros que sumaste en este periodo.');
    expect(formatMetricHelp('xp', null)).toBe('Puntos de experiencia que ganaste en este periodo.');
  });

  it('says «Desde el inicio» without dates', () => {
    expect(formatPeriodRange(null, null)).toBe('Desde el inicio');
  });
});
