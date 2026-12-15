namespace Terrun.Domain.Notifications;

// LLD §2.3 (M10, CTZ-62): one item of the inbox (P-27). It is also the outbox of the push: PushDispatchJob sends the
// ones with push_sent_at null, up to 5 attempts
public sealed class Notification
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public NotificationType Type { get; set; }

    public required string Title { get; set; }

    public required string Body { get; set; }

    // Internal link for the app as JSON, e.g. {"h3":"895f5e716bbffff"} opens P-13
    public required string Data { get; set; }

    public DateTimeOffset? ReadAt { get; set; }

    public DateTimeOffset? PushSentAt { get; set; }

    public short PushAttempts { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
