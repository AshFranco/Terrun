namespace Terrun.Domain.Territory;

// LLD §2.3 and §4.3 (CTZ-94, RF-23): the king or queen of a neighborhood, the runner who dominates most of its zones (at
// least territory.min_zones_for_ruler). One row per neighborhood, locked while it is recalculated
public sealed class NeighborhoodRuler
{
    public Guid NeighborhoodId { get; set; }

    public Guid? RulerId { get; set; }

    public int ZonesOwned { get; set; }

    public DateTimeOffset? RulerSince { get; set; }

    public DateTimeOffset RecalculatedAt { get; set; }

    public int Version { get; set; }
}
