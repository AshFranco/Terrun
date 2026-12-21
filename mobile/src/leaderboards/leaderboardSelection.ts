import type {
  LeaderboardMetric,
  LeaderboardPeriod,
  LeaderboardRequest,
  LeaderboardResponse,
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

/** Ranks 1 to 3 carry the hexagon; ties share a rank (1, 1, 3), so more than 3 rows may get one. */
export function isPodiumRank(rank: number): boolean {
  return rank >= 1 && rank <= 3;
}

/**
 * The fixed «Tu puesto» bar shows only when the runner is not already in the list: either they
 * have no place (`me = null`) or their place is outside the returned top.
 */
export function shouldShowMyPositionBar(
  response: Pick<LeaderboardResponse, 'items' | 'me'>,
  myUserId: string | null,
): boolean {
  if (response.me === null) {
    return true;
  }
  if (myUserId === null) {
    return true;
  }
  return !response.items.some((item) => item.runner.id === myUserId);
}
