namespace Terrun.Domain.Progression;

// LLD §2.3 (M8): a runner enrolled in a challenge; completed_at is set once, when progress reaches the goal
public sealed class ChallengeParticipant
{
    public Guid ChallengeId { get; set; }

    public Guid UserId { get; set; }

    public decimal Progress { get; set; }

    public DateTimeOffset JoinedAt { get; set; }

    public DateTimeOffset? CompletedAt { get; set; }
}
