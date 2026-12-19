namespace Terrun.Domain.Leaderboards;

// LLD §2.3 (M9, CTZ-42, D-78): the ranking of a closed week or month, saved by LeaderboardSnapshotJob. The period in
// course is calculated live; this keeps the closed ones as they were
public sealed class LeaderboardSnapshot
{
    public long Id { get; set; }

    public LeaderboardPeriod Period { get; set; }

    // First day of the period in the game calendar (a Monday, or day 1 of the month)
    public DateOnly PeriodStart { get; set; }

    public LeaderboardMetric Metric { get; set; }

    public LeaderboardScope Scope { get; set; }

    // The neighborhood of a neighborhood ranking; null in the global one
    public Guid? ScopeRef { get; set; }

    public Guid UserId { get; set; }

    public int Rank { get; set; }

    public decimal Value { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
