using Terrun.Api.Modules.Platform;
using Terrun.Domain.Leaderboards;

namespace Terrun.Api.Modules.Leaderboards.Services;

// D-78: weeks start on Monday at 00:00 and months on day 1 at 00:00, in the game calendar (AST), as /me/summary does
public static class LeaderboardPeriods
{
    public static DateOnly StartOf(LeaderboardPeriod period, DateOnly day) => period switch
    {
        LeaderboardPeriod.Week => day.AddDays(-(((int)day.DayOfWeek + 6) % 7)),
        _ => new DateOnly(day.Year, day.Month, 1),
    };

    public static DateOnly Next(LeaderboardPeriod period, DateOnly start) =>
        period == LeaderboardPeriod.Week ? start.AddDays(7) : start.AddMonths(1);

    public static bool IsStart(LeaderboardPeriod period, DateOnly day) => StartOf(period, day) == day;

    // The instant a day of the game begins
    public static DateTimeOffset At(DateOnly day)
    {
        var local = day.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(local, GameCalendar.TimeZone.GetUtcOffset(local)).ToUniversalTime();
    }

    // The period in course, or the last closed one
    public static DateOnly Current(LeaderboardPeriod period, DateTimeOffset now) => StartOf(period, GameCalendar.DayOf(now));

    public static DateOnly LastClosed(LeaderboardPeriod period, DateTimeOffset now) =>
        period == LeaderboardPeriod.Week ? Current(period, now).AddDays(-7) : Current(period, now).AddMonths(-1);
}
