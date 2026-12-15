namespace Terrun.Engine.Progression;

// LLD §4.4 and D-44: xp.level_curve = { base, exponent }. Every runner starts at level 1 and goes up one level at each
// threshold of the curve: level = 1 + the largest n with base × n^exponent ≤ total XP. With base 100 and exponent 1.5:
// level 2 at 100 XP, 3 at 283, 4 at 520, 5 at 800. Thresholds are rounded up to whole XP, so the boundary is exact (MT-17)
public sealed record LevelCurve(double Base, double Exponent)
{
    // XP needed to reach a level (level 1 = 0)
    public int XpForLevel(int level)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(level, 1);
        if (Base <= 0 || Exponent <= 0)
        {
            throw new InvalidOperationException("xp.level_curve needs a positive base and exponent.");
        }

        // The small epsilon keeps 100 × 4^1.5 = 800 at 800 when floating point gives 800.0000000001
        return level == 1 ? 0 : (int)Math.Ceiling((Base * Math.Pow(level - 1, Exponent)) - 1e-9);
    }

    public int LevelFor(long totalXp)
    {
        var level = 1;
        while (XpForLevel(level + 1) <= totalXp)
        {
            level++;
        }

        return level;
    }
}
