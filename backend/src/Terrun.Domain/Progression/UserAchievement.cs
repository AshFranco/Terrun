namespace Terrun.Domain.Progression;

// LLD §2.3 (M8): a medal a runner earned, once; activity_id is the activity that unlocked it, if any
public sealed class UserAchievement
{
    public Guid UserId { get; set; }

    public Guid AchievementId { get; set; }

    public DateTimeOffset EarnedAt { get; set; }

    public Guid? ActivityId { get; set; }
}
