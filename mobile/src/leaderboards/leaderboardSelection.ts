import type {
  LeaderboardMetric,
  LeaderboardPeriod,
  LeaderboardRequest,
  LeaderboardScope,
} from '@/api';

/** The scopes P-23 offers. The club scope of `/leaderboards` belongs to the club screens (P-21). */
export type RankingScope = Exclude<LeaderboardScope, 'club'>;

/** What P-23 shows: scope, neighborhood, metric and period, all kept in screen state. */
export type LeaderboardSelection = {
  scope: RankingScope;
  neighborhoodId: string | null;
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
};

export const LEADERBOARD_SCOPES: readonly RankingScope[] = ['global', 'neighborhood'];

export const LEADERBOARD_METRICS: readonly LeaderboardMetric[] = [
  'zones_owned',
  'zones_conquered',
  'distance_m',
  'xp',
];

export const LEADERBOARD_PERIODS: readonly LeaderboardPeriod[] = ['week', 'month', 'all'];

/** A run is not split by neighborhood, so a neighborhood ranks only territory (LLD §3.3, D-78). */
const NEIGHBORHOOD_METRICS: readonly LeaderboardMetric[] = ['zones_owned', 'zones_conquered'];

/** The server defaults (LLD §3.3): zones owned, this week, global. */
export const INITIAL_LEADERBOARD_SELECTION: LeaderboardSelection = {
  scope: 'global',
  neighborhoodId: null,
  metric: 'zones_owned',
  period: 'week',
};

export function isMetricAllowed(scope: RankingScope, metric: LeaderboardMetric): boolean {
  return scope === 'global' || NEIGHBORHOOD_METRICS.includes(metric);
}

/** Switching to a neighborhood with distance or XP selected falls back to zones owned. */
export function selectScope(
  selection: LeaderboardSelection,
  scope: RankingScope,
): LeaderboardSelection {
  const metric = isMetricAllowed(scope, selection.metric) ? selection.metric : 'zones_owned';
  return { ...selection, scope, metric };
}

/** A metric the current scope does not allow is ignored (its chip is hidden). */
export function selectMetric(
  selection: LeaderboardSelection,
  metric: LeaderboardMetric,
): LeaderboardSelection {
  return isMetricAllowed(selection.scope, metric) ? { ...selection, metric } : selection;
}

export function selectPeriod(
  selection: LeaderboardSelection,
  period: LeaderboardPeriod,
): LeaderboardSelection {
  return { ...selection, period };
}

export function selectNeighborhood(
  selection: LeaderboardSelection,
  neighborhoodId: string,
): LeaderboardSelection {
  return { ...selection, neighborhoodId };
}

/**
 * The request for the current selection, or `null` while a neighborhood ranking has no
 * neighborhood yet (the list is still loading).
 */
export function toLeaderboardRequest(selection: LeaderboardSelection): LeaderboardRequest | null {
  if (selection.scope === 'neighborhood') {
    if (!selection.neighborhoodId) {
      return null;
    }
    return {
      scope: 'neighborhood',
      ref: selection.neighborhoodId,
      metric: isMetricAllowed('neighborhood', selection.metric) ? selection.metric : 'zones_owned',
      period: selection.period,
    };
  }
  return { scope: 'global', ref: null, metric: selection.metric, period: selection.period };
}

export type PodiumSize = 'first' | 'second' | 'third';

/**
 * The podium hexagon size goes by rank, not by position: ties share it (two 1st places are both
 * the large filled hexagon).
 */
export function podiumSize(rank: number): PodiumSize {
  if (rank <= 1) {
    return 'first';
  }
  return rank === 2 ? 'second' : 'third';
}

/**
 * The first three rows go to the podium and the list starts with the fourth. With competition
 * ranks (1, 1, 3) the row in position n never ranks below n, so the podium holds ranks 1 to 3.
 */
export function splitPodium<T extends { rank: number }>(
  items: readonly T[],
): { podium: T[]; rest: T[] } {
  return { podium: items.slice(0, 3), rest: items.slice(3) };
}

/**
 * Left to right: the classic 2-1-3 when every rank is different; with a tie the server order is
 * kept (1-1-3 stays 1-1-3), so two equal places never look like different steps.
 */
export function orderPodium<T extends { rank: number }>(podium: readonly T[]): T[] {
  const distinct = new Set(podium.map((item) => item.rank)).size === podium.length;
  if (!distinct || podium.length < 2) {
    return [...podium];
  }
  const [first, second, third] = podium;
  return third ? [second!, first!, third] : [second!, first!];
}
