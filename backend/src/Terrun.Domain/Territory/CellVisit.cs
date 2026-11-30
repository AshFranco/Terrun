namespace Terrun.Domain.Territory;

// LLD §2.3 (M5): one sub-cell touched by one activity. Base of the conquest mask and of the 30-day dominion (CTZ-50)
public sealed class CellVisit
{
    public long Id { get; set; }

    public Guid UserId { get; set; }

    public Guid ActivityId { get; set; }

    public long ZoneH3 { get; set; }

    public long CellH3 { get; set; }

    // 0..6 inside the zone (cellToChildPos)
    public short Position { get; set; }

    // Day of the activity in the game calendar (America/Santo_Domingo, D-40)
    public DateOnly VisitDate { get; set; }
}
