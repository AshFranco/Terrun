namespace Terrun.Domain.Social;

// LLD §2.3 (M6): following a private profile stays pending until its owner accepts it
public sealed class Follow
{
    public Guid FollowerId { get; set; }

    public Guid FolloweeId { get; set; }

    public FollowStatus Status { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? AcceptedAt { get; set; }
}

public enum FollowStatus
{
    Pending,
    Accepted,
}
