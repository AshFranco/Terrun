using Microsoft.AspNetCore.Mvc;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Domain.Activities;

namespace Terrun.Api.Modules.Feed.Contracts;

// LLD §3.3 (M6, CTZ-61, D-46; P-14, CTZ-65): the community feed. Medals arrived with CTZ-70 and neighborhood crowns
// (ruler_gained) with CTZ-94
public enum FeedItemKind
{
    Activity,
    Conquest,
    OwnershipGained,
    ZoneStolen,
    Achievement,
    RulerGained,
}

// LLD §7.2: of another runner only the @handle is shown in the feed
public sealed record FeedRunner(Guid Id, string Handle);

public sealed record FeedZone(string H3, double[] Center);

// Route: complete for the owner, without the first and last privacy.route_trim_m meters for anyone else (MT-21)
public sealed record FeedActivity(
    Guid Id,
    ActivityType Type,
    string? Title,
    decimal? DistanceM,
    int? MovingTimeS,
    int? AvgPaceSPerKm,
    short NewZones,
    int XpEarned,
    RouteResponse Route,
    int KudosCount,
    int CommentCount,
    bool HasMyKudos);

// CTZ-70: a medal unlocked by the runner
public sealed record FeedAchievement(string Code, string Name, string Icon, int Xp);

// CTZ-94: the neighborhood whose crown the runner won
public sealed record FeedNeighborhood(Guid Id, string Name, string Slug);

public sealed record FeedItem(
    string Id,
    FeedItemKind Kind,
    DateTimeOffset OccurredAt,
    FeedRunner Runner,
    FeedActivity? Activity,
    FeedZone? Zone,
    FeedRunner? PreviousOwner,
    FeedAchievement? Achievement = null,
    FeedNeighborhood? Neighborhood = null);

public sealed record FeedPage(IReadOnlyList<FeedItem> Items, string? NextCursor);

// #221: the whole community (D-46), or only the caller and the runners they follow
public enum FeedScope
{
    Community,
    Following,
}

public sealed class FeedQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;

    [FromQuery(Name = "cursor")]
    public string? Cursor { get; set; }

    [FromQuery(Name = "scope")]
    public FeedScope Scope { get; set; } = FeedScope.Community;
}
