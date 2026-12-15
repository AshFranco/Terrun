namespace Terrun.Domain.Territory;

// LLD §2.3 (M5, CTZ-50): who dominates a zone now. One row per zone that someone has touched; owner_club_id arrives with
// the clubs of CTZ-69
public sealed class ZoneOwnership
{
    public long ZoneH3 { get; set; }

    public Guid? OwnerId { get; set; }

    public int OwnerPoints { get; set; }

    public DateTimeOffset? OwnedSince { get; set; }

    public DateTimeOffset RecalculatedAt { get; set; }

    public int Version { get; set; }
}
