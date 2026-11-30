using Terrun.Engine.Progression;

namespace Terrun.Engine.Tests.Progression;

// LLD §4.4 and D-47. 2026-11-30 is a Monday
public sealed class StreakCalculatorTests
{
    private static readonly DateOnly _monday = new(2026, 11, 30);

    [Theory]
    [InlineData("2026-11-30", "2026-11-30")]
    [InlineData("2026-12-06", "2026-11-30")]
    [InlineData("2026-12-07", "2026-12-07")]
    public void WeekOf_AnyDay_IsTheMondayOfItsIsoWeek(string day, string monday)
    {
        Assert.Equal(DateOnly.Parse(monday, System.Globalization.CultureInfo.InvariantCulture), StreakCalculator.WeekOf(DateOnly.Parse(day, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Fact]
    public void Compute_NoActivity_IsZero()
    {
        Assert.Equal((0, 0), StreakCalculator.Compute([], _monday));
    }

    // Three weeks in a row, the last one this week; two runs in the same week count once
    [Fact]
    public void Compute_ThreeConsecutiveWeeksUpToThisOne_IsThree()
    {
        DateOnly[] days = [_monday.AddDays(-14), _monday.AddDays(-7), _monday.AddDays(-5), _monday.AddDays(2), _monday.AddDays(3)];

        Assert.Equal((3, 3), StreakCalculator.Compute(days, _monday.AddDays(3)));
    }

    // Last activity in the previous week: this week is not over, so the streak is still alive
    [Fact]
    public void Compute_LastActivityLastWeek_StreakStillAlive()
    {
        DateOnly[] days = [_monday.AddDays(-14), _monday.AddDays(-7)];

        Assert.Equal((2, 2), StreakCalculator.Compute(days, _monday.AddDays(6)));
    }

    // A whole week ended without activity: the current streak is broken, the longest is kept
    [Fact]
    public void Compute_WholeWeekWithoutActivity_BreaksTheCurrentStreakButKeepsTheLongest()
    {
        DateOnly[] days = [_monday.AddDays(-35), _monday.AddDays(-28), _monday.AddDays(-21), _monday.AddDays(-7 * 2)];

        Assert.Equal((0, 4), StreakCalculator.Compute(days, _monday));
    }

    [Fact]
    public void Compute_GapInTheMiddle_CurrentIsTheLastRun()
    {
        DateOnly[] days = [_monday.AddDays(-42), _monday.AddDays(-35), _monday.AddDays(-28), _monday.AddDays(-7), _monday];

        Assert.Equal((2, 3), StreakCalculator.Compute(days, _monday));
    }
}
