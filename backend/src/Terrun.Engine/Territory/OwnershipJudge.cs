namespace Terrun.Engine.Territory;

// LLD §4.3: the points of a runner in a zone in the window, and the order in which they reached them (lower = first)
public sealed record OwnershipStanding(Guid UserId, int Points, long ReachedOrder);

public enum OwnershipChange
{
    None,
    Gained,
    Stolen,
    LostInactivity,
}

public sealed record OwnershipVerdict(Guid? OwnerId, int OwnerPoints, OwnershipChange Change);

// LLD §4.3 (CTZ-50): who owns a zone. The runner with most points in the last territory.ownership_window_days days owns
// it if they have at least territory.min_ownership_points. A tie keeps the current owner (MT-11); with no owner among the
// tied, whoever reached those points first wins
public static class OwnershipJudge
{
    public static OwnershipVerdict Judge(Guid? currentOwner, IReadOnlyList<OwnershipStanding> standings, int minPoints)
    {
        Guid? bestId = null;
        var bestPoints = 0;
        if (standings.Count > 0)
        {
            var max = standings.Max(s => s.Points);
            var tied = standings.Where(s => s.Points == max).ToList();
            var best = tied.FirstOrDefault(s => s.UserId == currentOwner) ?? tied.OrderBy(s => s.ReachedOrder).First();
            if (best.Points >= minPoints)
            {
                (bestId, bestPoints) = (best.UserId, best.Points);
            }
        }

        var change = bestId == currentOwner ? OwnershipChange.None
            : currentOwner is null ? OwnershipChange.Gained
            : bestId is null ? OwnershipChange.LostInactivity
            : OwnershipChange.Stolen;
        return new OwnershipVerdict(bestId, bestPoints, change);
    }
}
