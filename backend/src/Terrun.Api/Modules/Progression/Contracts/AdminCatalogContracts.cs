using Terrun.Domain.Progression;

namespace Terrun.Api.Modules.Progression.Contracts;

// LLD §3.3 (M8, D-77): the catalog of challenges and medals as an admin manages it

// recurrenceDays: when it ends, ChallengeCloseJob opens the next edition of that many days (D-47)
public sealed record AdminChallengeRequest(
    string? Title,
    string? Description,
    ChallengeMetric? Metric,
    decimal? Goal,
    DateTimeOffset? StartsAt,
    DateTimeOffset? EndsAt,
    int? Xp,
    short? RecurrenceDays);

public sealed record AdminChallengeResponse(
    Guid Id,
    string Title,
    string Description,
    ChallengeMetric Metric,
    decimal Goal,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    int Xp,
    short? RecurrenceDays,
    bool IsActive,
    int Participants,
    Guid? CreatedBy);

// rule: { metric, threshold } with the metrics of LLD §4.4
public sealed record AchievementRuleBody(string? Metric, double? Threshold);

public sealed record AdminAchievementRequest(
    string? Code,
    string? Name,
    string? Description,
    string? Icon,
    AchievementCategory? Category,
    AchievementRuleBody? Rule,
    int? Xp,
    short? SortOrder);

public sealed record AdminAchievementResponse(
    Guid Id,
    string Code,
    string Name,
    string Description,
    string Icon,
    AchievementCategory Category,
    AchievementRuleBody Rule,
    int Xp,
    short SortOrder,
    bool IsActive,
    int Earned);
