namespace Terrun.Engine.Progression;

// LLD §4.4 (CTZ-70, D-47): a streak counts consecutive ISO weeks (Monday to Sunday, in the game calendar) with at least one
// processed activity. The current streak is still alive during a week without activity yet: it breaks only when a whole
// week ends empty
public static class StreakCalculator
{
    public static DateOnly WeekOf(DateOnly day) => day.AddDays(-(((int)day.DayOfWeek + 6) % 7));

    public static (int Current, int Longest) Compute(IEnumerable<DateOnly> activityDays, DateOnly today)
    {
        var weeks = activityDays.Select(WeekOf).Distinct().Order().ToList();
        if (weeks.Count == 0)
        {
            return (0, 0);
        }

        var longest = 1;
        var run = 1;
        for (var i = 1; i < weeks.Count; i++)
        {
            run = weeks[i] == weeks[i - 1].AddDays(7) ? run + 1 : 1;
            longest = Math.Max(longest, run);
        }

        // run is now the streak that ends at the last week with activity; it is current if that week is this one or the last
        var thisWeek = WeekOf(today);
        var current = weeks[^1] >= thisWeek.AddDays(-7) ? run : 0;
        return (current, longest);
    }
}
