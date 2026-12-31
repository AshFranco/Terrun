using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Social;

namespace Terrun.Api.Modules.Social.Contracts;

// LLD §3.2 (M2 and M6, #221; P-11, P-16, P-18, P-19, P-31)

// What everybody sees of a runner, also with a private profile (§7.2). FollowStatus is the caller's: null = not following
public sealed record RunnerSummaryResponse(Guid Id, string DisplayName, string Handle, string? PhotoUrl, int Level, bool IsPrivate, FollowStatus? FollowStatus);

public sealed record RunnerPage(IReadOnlyList<RunnerSummaryResponse> Items, string? NextCursor);

// Details is null when the profile is private and the caller is not an accepted follower
public sealed record RunnerProfileResponse(RunnerSummaryResponse Runner, bool IsMe, bool FollowsMe, RunnerDetailsResponse? Details);

public sealed record RunnerDetailsResponse(
    string? Bio,
    string? City,
    string? Country,
    int Followers,
    int Following,
    long TotalDistanceM,
    long TotalTimeS,
    int TotalActivities,
    int ZonesConquered,
    int ZonesOwned,
    int TotalXp,
    int CurrentStreakWeeks,
    int LongestStreakWeeks,
    DateTimeOffset MemberSince);

public sealed record RunnerTerritoryResponse(int ZonesOwned, IReadOnlyList<RunnerZoneResponse> Zones);

// Center in [lon, lat], as in GeoJSON
public sealed record RunnerZoneResponse(string H3, double[] Center, int Points, DateTimeOffset? OwnedSince);

public sealed record FollowResponse(FollowStatus Status);

public sealed record CreateCommentRequest(string Body);

public sealed record CommentResponse(Guid Id, RunnerSummaryResponse Author, string Body, DateTimeOffset CreatedAt, bool CanDelete);

public sealed record CommentPage(IReadOnlyList<CommentResponse> Items, string? NextCursor);

// LLD §3.1: cursor pagination, newest first
public sealed class SocialPageQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;

    [FromQuery(Name = "cursor")]
    public string? Cursor { get; set; }
}

public sealed class RunnerSearchQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "search")]
    public string Search { get; set; } = "";

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;
}
