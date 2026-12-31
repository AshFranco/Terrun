namespace Terrun.Domain.Moderation;

// LLD §2.3 (M12, CTZ-77): a runner reports something once; TargetId points to the table TargetType says, without a
// foreign key, so the report outlives what it reported
public sealed class Report
{
    public Guid Id { get; set; }

    public Guid ReporterId { get; set; }

    public ReportTarget TargetType { get; set; }

    public Guid TargetId { get; set; }

    public ReportReason Reason { get; set; }

    public string? Details { get; set; }

    public ReportStatus Status { get; set; } = ReportStatus.Open;

    public Guid? ResolvedBy { get; set; }

    public string? Resolution { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? ResolvedAt { get; set; }
}

public enum ReportTarget
{
    User,
    Activity,
    Comment,
    Club,
}

public enum ReportReason
{
    Spam,
    Harassment,
    Cheating,
    Inappropriate,
    Other,
}

public enum ReportStatus
{
    Open,
    InReview,
    Resolved,
    Dismissed,
}
