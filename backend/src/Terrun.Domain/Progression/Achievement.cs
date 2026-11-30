namespace Terrun.Domain.Progression;

// LLD §2.3 (M8, CTZ-70): a medal of the catalog (CTZ-37). rule = {"metric": "...", "threshold": n} (§4.4)
public sealed class Achievement
{
    public Guid Id { get; set; }

    public required string Code { get; set; }

    public required string Name { get; set; }

    public required string Description { get; set; }

    public required string Icon { get; set; }

    public AchievementCategory Category { get; set; }

    public required string Rule { get; set; }

    public int Xp { get; set; }

    public bool IsActive { get; set; } = true;

    public short SortOrder { get; set; }
}
