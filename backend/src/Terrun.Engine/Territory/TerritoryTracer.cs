using Terrun.Engine.Tracks;

namespace Terrun.Engine.Territory;

// LLD §4.2: walks every valid leg of the cleaned track, adding a point every territory.densify_step_m meters (so a fast
// leg cannot skip a sub-cell), and returns each touched sub-cell once, in the order the runner reached it. Invalid legs
// (too fast, MT-03), discarded points and the gap between two segments (a pause, MT-14) add no territory
public static class TerritoryTracer
{
    public static IReadOnlyList<SubCell> Trace(IReadOnlyList<TrackPoint> points, CleaningResult cleaning, TerritoryRules rules)
    {
        if (rules.DensifyStepM <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(rules), rules.DensifyStepM, "territory.densify_step_m must be positive.");
        }

        var bySeq = points.ToDictionary(p => p.Seq);
        var seen = new HashSet<long>();
        var cells = new List<SubCell>();
        foreach (var leg in cleaning.Legs.Where(l => l.IsValid))
        {
            var from = bySeq[leg.FromSeq];
            var to = bySeq[leg.ToSeq];
            var steps = Math.Max(1, (int)Math.Ceiling(leg.DistanceM / rules.DensifyStepM));
            for (var i = 0; i <= steps; i++)
            {
                var t = (double)i / steps;
                var cell = H3Grid.Locate(from.Lat + ((to.Lat - from.Lat) * t), from.Lon + ((to.Lon - from.Lon) * t), rules.ZoneResolution);
                if (seen.Add(cell.CellH3))
                {
                    cells.Add(cell);
                }
            }
        }

        return cells;
    }
}
