namespace Terrun.Domain.Notifications;

// CTZ-62 (D-45): Expo accepts a message with a ticket and reports most delivery errors (DeviceNotRegistered included) later
// in its receipt. The ticket is kept until its receipt is checked, so a dead token is deactivated
public sealed class PushTicket
{
    public required string Id { get; set; }

    public Guid DeviceId { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
