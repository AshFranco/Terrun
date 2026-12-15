using Terrun.Engine.Progression;

namespace Terrun.Engine.Tests.Progression;

// LLD §4.4, D-44 and MT-17 (docs/qa/04-CASOS/MT-17.md). Curve of the seed: base 100, exponent 1.5
public sealed class LevelCurveTests
{
    private static readonly LevelCurve _curve = new(100, 1.5);

    // 100 × n^1.5 rounded up: n=1 → 100, n=2 → 282.84 → 283, n=3 → 519.62 → 520, n=4 → 800, n=9 → 2,700
    [Theory]
    [InlineData(1, 0)]
    [InlineData(2, 100)]
    [InlineData(3, 283)]
    [InlineData(4, 520)]
    [InlineData(5, 800)]
    [InlineData(10, 2700)]
    public void XpForLevel_SeedCurve_IsTheRoundedUpThreshold(int level, int xp)
    {
        Assert.Equal(xp, _curve.XpForLevel(level));
    }

    // MT-17: exactly on a threshold is the new level; one XP less is the previous one
    [Theory]
    [Trait("Case", "MT-17")]
    [InlineData(0, 1)]
    [InlineData(99, 1)]
    [InlineData(100, 2)]
    [InlineData(282, 2)]
    [InlineData(283, 3)]
    [InlineData(799, 4)]
    [InlineData(800, 5)]
    [InlineData(2699, 9)]
    [InlineData(2700, 10)]
    public void LevelFor_TotalXpAroundEachThreshold_IsTheRightLevel(long totalXp, int level)
    {
        Assert.Equal(level, _curve.LevelFor(totalXp));
    }

    [Fact]
    public void LevelFor_NegativeXp_IsLevelOne()
    {
        Assert.Equal(1, _curve.LevelFor(-50));
    }

    [Fact]
    public void XpForLevel_LevelZero_Throws()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => _curve.XpForLevel(0));
    }

    [Theory]
    [InlineData(0, 1.5)]
    [InlineData(100, 0)]
    public void XpForLevel_CurveNotPositive_Throws(double @base, double exponent)
    {
        Assert.Throws<InvalidOperationException>(() => new LevelCurve(@base, exponent).XpForLevel(2));
    }
}
