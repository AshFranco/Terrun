namespace Terrun.Domain.Progression;

// LLD §2.3 (M8, CTZ-70, D-47): a challenge with a window [starts_at, ends_at). A recurring one (recurrence_days) opens its
// next edition when it ends. created_by is null for the ones of the system seed; club_id is null for global ones
public sealed class Challenge
{
    public Guid Id { get; set; }

    public required string Title { get; set; }

    public required string Description { get; set; }

    public ChallengeMetric Metric { get; set; }

    public decimal Goal { get; set; }

    public DateTimeOffset StartsAt { get; set; }

    public DateTimeOffset EndsAt { get; set; }

    public int Xp { get; set; }

    public Guid? ClubId { get; set; }

    public Guid? CreatedBy { get; set; }

    public bool IsActive { get; set; } = true;

    public short? RecurrenceDays { get; set; }
}
