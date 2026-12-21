using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Leaderboards;

namespace Terrun.Api.Modules.Leaderboards.Contracts;

// LLD §3.3 (M9, RF-27, CTZ-42, D-78). The query values are snake_case text, as in the JSON of the API:
// metric = zones_owned | zones_conquered | distance_m | xp; period = week | month | all; scope = global | neighborhood | club
public sealed class LeaderboardQuery
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 100;

    [FromQuery(Name = "metric")]
    public string Metric { get; set; } = "zones_owned";

    [FromQuery(Name = "period")]
    public string Period { get; set; } = "week";

    [FromQuery(Name = "scope")]
    public string Scope { get; set; } = "global";

    // The neighborhood of scope=neighborhood or the club of scope=club
    [FromQuery(Name = "ref")]
    public Guid? Ref { get; set; }

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;
}

// A closed week (start = its Monday) or month (start = its day 1), YYYY-MM-DD in the game calendar
public sealed class LeaderboardHistoryQuery
{
    [FromQuery(Name = "metric")]
    public string Metric { get; set; } = "zones_owned";

    [FromQuery(Name = "period")]
    public string Period { get; set; } = "week";

    [FromQuery(Name = "start")]
    public DateOnly? Start { get; set; }

    [FromQuery(Name = "scope")]
    public string Scope { get; set; } = "global";

    [FromQuery(Name = "ref")]
    public Guid? Ref { get; set; }

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = LeaderboardQuery.DefaultLimit;
}

// week and month are periods of the game calendar; all is everything so far
public enum LeaderboardRange
{
    Week,
    Month,
    All,
}

// Of a runner only the @handle is public (LLD §7.2)
public sealed record LeaderboardRunner(Guid Id, string Handle);

public sealed record LeaderboardEntry(int Rank, LeaderboardRunner Runner, decimal Value);

// The caller's place even outside the top; null if they have nothing in this ranking
public sealed record LeaderboardPosition(int Rank, decimal Value);

public sealed record LeaderboardResponse(
    LeaderboardMetric Metric,
    LeaderboardRange Period,
    LeaderboardScope Scope,
    Guid? Ref,
    DateTimeOffset? PeriodStart,
    DateTimeOffset? PeriodEnd,
    IReadOnlyList<LeaderboardEntry> Items,
    LeaderboardPosition? Me);
