using Terrun.Domain.Activities;
using Terrun.Domain.Moderation;

namespace Terrun.Api.Modules.Moderation.Contracts;

// LLD §3.2 (M12, CTZ-77a, D-70): GET /admin/reviews, oldest first. Status defaults to pending
public sealed record ReviewListQuery(ReviewStatus Status = ReviewStatus.Pending, int Limit = ReviewListQuery.DefaultLimit)
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 100;
}

public enum ReviewDecision
{
    Approve,
    Reject,
}

// Decision is nullable only so that a missing value is a 400 instead of silently becoming "approve" (lesson of #199)
public sealed record ResolveReviewRequest(ReviewDecision? Decision, string? Note = null);

public sealed record ViolatedRuleResponse(string Rule, double Value, double Limit);

// What the moderator needs to judge without opening the route: who ran, when and how fast
public sealed record ReviewActivityResponse(
    Guid Id,
    Guid UserId,
    string Handle,
    ActivityType Type,
    ActivityStatus Status,
    DateTimeOffset StartedAt,
    DateTimeOffset EndedAt,
    decimal? DistanceM,
    int? MovingTimeS,
    int? AvgPaceSPerKm,
    decimal? MaxSpeedMps);

public sealed record ReviewResponse(
    Guid Id,
    ReviewStatus Status,
    IReadOnlyList<ViolatedRuleResponse> ViolatedRules,
    ReviewActivityResponse Activity,
    Guid? ReviewerId,
    string? Note,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ResolvedAt);
