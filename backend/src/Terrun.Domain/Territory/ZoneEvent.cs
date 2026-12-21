namespace Terrun.Domain.Territory;

// LLD §2.3 (M5, CTZ-50): the history of a zone. A stolen event is the source of the zone_stolen notification (CTZ-62)
// and of the XP of the steal (CTZ-51). ruler_gained and ruler_lost (CTZ-94, D-72) belong to a neighborhood: zone_h3 is the
// zone whose change moved the crown (null when the nightly job recalculates it), user_id the new ruler and
// previous_owner_id the one who lost the title
public sealed class ZoneEvent
{
    public long Id { get; set; }

    public long? ZoneH3 { get; set; }

    public Guid? NeighborhoodId { get; set; }

    public ZoneEventType Type { get; set; }

    public Guid? UserId { get; set; }

    public Guid? PreviousOwnerId { get; set; }

    public Guid? ActivityId { get; set; }

    public int Points { get; set; }

    public DateTimeOffset OccurredAt { get; set; }
}
