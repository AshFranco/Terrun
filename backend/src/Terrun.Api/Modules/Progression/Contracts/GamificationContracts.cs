using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Progression;

namespace Terrun.Api.Modules.Progression.Contracts;

// LLD §3.3 (M8, CTZ-70, D-47; P-24, P-25, P-26, CTZ-72)

// progress/target: the bar of the medal (null for the medals about a single activity, like "started before 7:00")
public sealed record AchievementResponse(
    string Code,
    string Name,
    string Description,
    string Icon,
    AchievementCategory Category,
    int Xp,
    bool IsEarned,
    DateTimeOffset? EarnedAt,
    double? Progress,
    double Target);

public sealed record EarnedAchievementResponse(string Code, string Name, string Icon, AchievementCategory Category, DateTimeOffset EarnedAt);

public enum ChallengeStatus
{
    Active,
    Upcoming,
    Finished,
}

public sealed record MyChallengeProgress(decimal Progress, DateTimeOffset JoinedAt, DateTimeOffset? CompletedAt);

public sealed record ChallengeResponse(
    Guid Id,
    string Title,
    string Description,
    ChallengeMetric Metric,
    decimal Goal,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    int Xp,
    ChallengeStatus Status,
    int Participants,
    MyChallengeProgress? Mine);

public sealed record ChallengeStanding(int Rank, Guid RunnerId, string Handle, decimal Progress, DateTimeOffset? CompletedAt);

public sealed class ChallengeListQuery
{
    [FromQuery(Name = "status")]
    public ChallengeStatus Status { get; set; } = ChallengeStatus.Active;
}
