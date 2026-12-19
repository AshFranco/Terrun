namespace Terrun.Domain.Leaderboards;

// LLD §2.3 (M9, D-78): the closed periods kept in leaderboard_snapshot
public enum LeaderboardPeriod
{
    Week,
    Month,
}

public enum LeaderboardMetric
{
    ZonesOwned,
    ZonesConquered,
    DistanceM,
    Xp,
}

// Club arrives with CTZ-69; city and friends are P2 (D-78)
public enum LeaderboardScope
{
    Global,
    Neighborhood,
}
