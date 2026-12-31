namespace Terrun.Domain.Social;

public sealed class Comment
{
    public Guid Id { get; set; }

    public Guid ActivityId { get; set; }

    public Guid UserId { get; set; }

    public required string Body { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? EditedAt { get; set; }

    // Deleted comments stay for the moderators but nobody sees them
    public DateTimeOffset? DeletedAt { get; set; }
}
