namespace Terrun.Api.Modules.Platform;

// The days, weeks and months of the game follow the time of the Dominican Republic (AST, UTC-4, no daylight saving):
// the scheduled jobs (§6) and the period summaries (/me/summary) use the same calendar
public static class GameCalendar
{
    public const string TimeZoneId = "America/Santo_Domingo";

    public static TimeZoneInfo TimeZone => TimeZoneInfo.FindSystemTimeZoneById(TimeZoneId);

    // The day of the game (AST) of an instant: the visit dates and the 30-day window of the dominion use it
    public static DateOnly DayOf(DateTimeOffset instant) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, TimeZone).DateTime);
}
