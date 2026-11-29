namespace Terrun.Domain.Territory;

// LLD §2.3 (M5): a runner reached territory.conquest_threshold sub-cells of a zone; one per runner and zone, for good,
// unless deleting activities takes the zone below the threshold again (§4.5)
public sealed class Conquest
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public long ZoneH3 { get; set; }

    // The activity that completed the threshold; null if that activity was deleted and the zone is still conquered
    public Guid? ActivityId { get; set; }

    public DateTimeOffset ConqueredAt { get; set; }
}
