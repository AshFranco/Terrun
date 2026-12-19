using NetTopologySuite.Geometries;

namespace Terrun.Domain.Territory;

// LLD §2.3 (M5): an H3 hexagon of resolution territory.zone_resolution, created the first time a route touches it.
// The neighborhood arrives with CTZ-94
public sealed class Zone
{
    public long H3 { get; set; }

    public required Polygon Polygon { get; set; }

    public required Point Center { get; set; }

    // CTZ-94: the neighborhood that contains the center of the zone; null outside the neighborhoods of the game
    public Guid? NeighborhoodId { get; set; }

    public string? City { get; set; }

    public string? Country { get; set; }

    // Runners who have conquered the zone (5 of 7); kept by the territory stage and by the deletion of an activity
    public int TotalConquerors { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
