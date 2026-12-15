using Terrun.Engine.Progression;

namespace Terrun.Engine.Tests.Progression;

public sealed class XpRulesTests
{
    private static readonly XpRules _rules = new(PerKm: 10, Conquest: 50, Ownership: 30, Steal: 40);

    [Theory]
    [InlineData(5400, 54)]
    [InlineData(999.9, 9)]
    [InlineData(99, 0)]
    [InlineData(0, 0)]
    [InlineData(-10, 0)]
    public void ForDistance_Meters_GivesTenXpPerKilometerRoundedDown(double meters, int xp)
    {
        Assert.Equal(xp, _rules.ForDistance(meters));
    }
}
