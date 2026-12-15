using Terrun.Engine.Progression;

namespace Terrun.Engine.Tests.Progression;

// LLD §4.4: the 9 metrics of the catalog of CTZ-37
public sealed class AchievementRuleTests
{
    private static readonly ProgressSnapshot _runner = new(
        TotalDistanceM: 25_000, TotalActivities: 5, ZonesConquered: 1, ZonesOwned: 0, TotalSteals: 0, StreakWeeks: 2, Level: 2,
        ActivityDistanceM: 5_400, ActivityStartHour: 6);

    [Theory]
    [InlineData("""{"metric":"total_activities","threshold":5}""", true)]
    [InlineData("""{"metric":"total_activities","threshold":15}""", false)]
    [InlineData("""{"metric":"total_distance_m","threshold":25000}""", true)]
    [InlineData("""{"metric":"activity_distance_m","threshold":5000}""", true)]
    [InlineData("""{"metric":"activity_distance_m","threshold":10000}""", false)]
    [InlineData("""{"metric":"zones_conquered","threshold":1}""", true)]
    [InlineData("""{"metric":"zones_owned","threshold":1}""", false)]
    [InlineData("""{"metric":"total_steals","threshold":1}""", false)]
    [InlineData("""{"metric":"streak_weeks","threshold":2}""", true)]
    [InlineData("""{"metric":"started_before_hour","threshold":7}""", true)]
    [InlineData("""{"metric":"started_before_hour","threshold":6}""", false)]
    [InlineData("""{"metric":"level","threshold":5}""", false)]
    public void IsMet_RuleOfTheCatalog_ComparesWithTheRunner(string json, bool met)
    {
        Assert.Equal(met, AchievementRule.Parse(json).IsMet(_runner));
    }

    // Without an activity (daily reconciliation) the rules about a single activity never unlock
    [Theory]
    [InlineData("""{"metric":"activity_distance_m","threshold":1}""")]
    [InlineData("""{"metric":"started_before_hour","threshold":24}""")]
    public void IsMet_ActivityMetricWithoutActivity_IsFalse(string json)
    {
        Assert.False(AchievementRule.Parse(json).IsMet(_runner with { ActivityDistanceM = null, ActivityStartHour = null }));
    }

    [Theory]
    [InlineData("""{"metric":"kudos","threshold":1}""")]
    [InlineData("""{"threshold":1}""")]
    public void Parse_UnknownOrMissingMetric_Throws(string json)
    {
        Assert.ThrowsAny<Exception>(() => AchievementRule.Parse(json));
    }

    [Fact]
    public void Value_ActivityMetric_IsTheActivityValueAndStartHourHasNone()
    {
        Assert.Equal(5_400, AchievementRule.Parse("""{"metric":"activity_distance_m","threshold":5000}""").Value(_runner));
        Assert.Null(AchievementRule.Parse("""{"metric":"started_before_hour","threshold":7}""").Value(_runner));
    }
}
