using NetTopologySuite.Geometries;

namespace Terrun.Domain.Territory;

// LLD §2.3 (M5, CTZ-94, RF-23, D-13): a neighborhood of the game. Its zones are the ones whose center falls inside the
// boundary (zone.neighborhood_id); the 6 of the Distrito Nacional come from docs/producto/barrios (CTZ-93)
public sealed class Neighborhood
{
    public Guid Id { get; set; }

    public required string Name { get; set; }

    public required string Slug { get; set; }

    public required string City { get; set; }

    public required string Country { get; set; }

    public required MultiPolygon Boundary { get; set; }

    public NeighborhoodSource Source { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
