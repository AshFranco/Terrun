using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Identity;
using Terrun.Domain.Moderation;

namespace Terrun.Api.Modules.Moderation.Contracts;

// LLD §3.2 (M12, CTZ-77; P-33). The enums are nullable only so that a missing value is a 400 (lesson of #199)
public sealed record CreateReportRequest(ReportTarget? TargetType, Guid TargetId, ReportReason? Reason, string? Details = null);

public sealed record ReportCreatedResponse(Guid Id, ReportStatus Status);

// Oldest first while open or in review, latest decision first afterwards
public sealed record ReportListQuery(ReportStatus Status = ReportStatus.Open, int Limit = ReportListQuery.DefaultLimit)
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 100;
}

public enum ReportDecision
{
    TakeInReview,
    Resolve,
    Dismiss,
}

// Only together with "resolve". HideContent deletes a comment or makes an activity private; SuspendUser suspends the
// reported runner, or the author of what was reported
public enum ReportAction
{
    None,
    HideContent,
    SuspendUser,
}

public sealed record ResolveReportRequest(ReportDecision? Decision, ReportAction Action = ReportAction.None, string? Note = null);

// Target is null when what was reported no longer exists
public sealed record ReportResponse(
    Guid Id,
    ReportStatus Status,
    ReportTarget TargetType,
    Guid TargetId,
    ReportTargetResponse? Target,
    ReportReason Reason,
    string? Details,
    Guid ReporterId,
    string ReporterHandle,
    Guid? ResolvedBy,
    string? Resolution,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ResolvedAt);

// The runner behind it and the text a moderator judges: the comment, the title of the activity or the name of the club
public sealed record ReportTargetResponse(Guid UserId, string Handle, string? Text);

public sealed record SuspendUserRequest(bool? IsSuspended, string? Note = null);

public sealed record ChangeRoleRequest(UserRole? Role);

public sealed record AdminUserResponse(Guid Id, string Handle, UserRole Role, UserStatus Status);

public sealed class AuditLogQuery
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 200;

    [FromQuery(Name = "userId")]
    public Guid? UserId { get; set; }

    [FromQuery(Name = "action")]
    public string? Action { get; set; }

    [FromQuery(Name = "from")]
    public DateTimeOffset? From { get; set; }

    [FromQuery(Name = "to")]
    public DateTimeOffset? To { get; set; }

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;

    // The id of the last row of the previous page
    [FromQuery(Name = "beforeId")]
    public long? BeforeId { get; set; }
}

// Data is the raw JSON of the row
public sealed record AuditLogResponse(long Id, Guid? UserId, string Action, string Entity, string? EntityId, string? Data, string? Ip, DateTimeOffset OccurredAt);
