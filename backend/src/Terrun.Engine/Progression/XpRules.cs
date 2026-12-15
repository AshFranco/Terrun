namespace Terrun.Engine.Progression;

// LLD §2.4: xp.per_km, xp.conquest, xp.ownership and xp.steal
public sealed record XpRules(int PerKm, int Conquest, int Ownership, int Steal)
{
    // RF-24: XP for the valid distance, in whole XP rounded down (5,400 m × 10 XP/km = 54 XP)
    public int ForDistance(double distanceM) => distanceM <= 0 ? 0 : (int)Math.Floor(distanceM * PerKm / 1000);
}
