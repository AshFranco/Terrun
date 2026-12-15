using System.Text.Json;

namespace Terrun.Engine.Progression;

// LLD §4.4: the metrics a medal can use. The ones about an activity (its distance, its start hour) only unlock right after
// that activity; the others are totals of the runner
public static class AchievementMetric
{
    public const string TotalDistanceM = "total_distance_m";
    public const string ActivityDistanceM = "activity_distance_m";
    public const string TotalActivities = "total_activities";
    public const string ZonesConquered = "zones_conquered";
    public const string ZonesOwned = "zones_owned";
    public const string TotalSteals = "total_steals";
    public const string StreakWeeks = "streak_weeks";
    public const string StartedBeforeHour = "started_before_hour";
    public const string Level = "level";

    public static readonly IReadOnlySet<string> All = new HashSet<string>
    {
        TotalDistanceM, ActivityDistanceM, TotalActivities, ZonesConquered, ZonesOwned, TotalSteals, StreakWeeks, StartedBeforeHour, Level,
    };
}

// What the rules are checked against. Activity fields are null when there is no activity (the daily reconciliation)
public sealed record ProgressSnapshot(
    long TotalDistanceM,
    int TotalActivities,
    int ZonesConquered,
    int ZonesOwned,
    int TotalSteals,
    int StreakWeeks,
    int Level,
    double? ActivityDistanceM = null,
    int? ActivityStartHour = null);

public sealed record AchievementRule(string Metric, double Threshold)
{
    public static AchievementRule Parse(string json)
    {
        using var document = JsonDocument.Parse(json);
        var metric = document.RootElement.GetProperty("metric").GetString()
            ?? throw new FormatException("An achievement rule needs a metric.");
        if (!AchievementMetric.All.Contains(metric))
        {
            throw new FormatException($"Unknown achievement metric '{metric}'.");
        }

        return new AchievementRule(metric, document.RootElement.GetProperty("threshold").GetDouble());
    }

    // started_before_hour = 7 is met by an activity that started before 07:00 (game calendar)
    public bool IsMet(ProgressSnapshot snapshot) => Metric == AchievementMetric.StartedBeforeHour
        ? snapshot.ActivityStartHour is { } hour && hour < Threshold
        : Value(snapshot) is { } value && value >= Threshold;

    // The runner's current value for the progress bar of P-24 (null for the metrics about a single activity)
    public double? Value(ProgressSnapshot snapshot) => Metric switch
    {
        AchievementMetric.TotalDistanceM => snapshot.TotalDistanceM,
        AchievementMetric.ActivityDistanceM => snapshot.ActivityDistanceM,
        AchievementMetric.TotalActivities => snapshot.TotalActivities,
        AchievementMetric.ZonesConquered => snapshot.ZonesConquered,
        AchievementMetric.ZonesOwned => snapshot.ZonesOwned,
        AchievementMetric.TotalSteals => snapshot.TotalSteals,
        AchievementMetric.StreakWeeks => snapshot.StreakWeeks,
        AchievementMetric.Level => snapshot.Level,
        _ => null,
    };
}
