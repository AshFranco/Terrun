using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Modules.Platform;
using Terrun.Domain.Progression;
using Terrun.Engine.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §4.4 (RF-25, CTZ-70, D-47): after each activity the active medals the runner does not have yet are checked against
// their totals (already updated by StatsStep) and that activity. Each new medal is stored once, pays its XP (reference
// achievement:<id>) and sends the alert; the feed shows it (CTZ-61). The XP of a medal can raise the level, so the check
// repeats until nothing new unlocks. The daily reconciliation also checks the runners without an activity (a steal of the
// nightly job, a level reached by reconciled XP)
public sealed class AchievementService(TerrunDbContext db, XpLedger xp, NotificationWriter notifications, TimeProvider clock)
{
    private const int _maxRounds = 5;

    public async Task<int> EvaluateAsync(Guid userId, CurrentActivity? activity, CancellationToken cancellationToken)
    {
        var earned = 0;
        for (var round = 0; round < _maxRounds; round++)
        {
            var snapshot = await SnapshotAsync(userId, activity, cancellationToken);
            if (snapshot is null)
            {
                return earned;
            }

            var pending = await db.Achievements.AsNoTracking()
                .Where(a => a.IsActive && !db.UserAchievements.Any(u => u.UserId == userId && u.AchievementId == a.Id))
                .OrderBy(a => a.SortOrder)
                .ToListAsync(cancellationToken);
            var unlocked = pending.Where(a => AchievementRule.Parse(a.Rule).IsMet(snapshot)).ToList();
            if (unlocked.Count == 0)
            {
                return earned;
            }

            var now = clock.GetUtcNow();
            var activityId = activity?.Id;
            foreach (var achievement in unlocked)
            {
                var inserted = await db.Database.ExecuteSqlAsync(
                    $"""
                    INSERT INTO user_achievement (user_id, achievement_id, earned_at, activity_id)
                    VALUES ({userId}, {achievement.Id}, {now}, {activityId})
                    ON CONFLICT (user_id, achievement_id) DO NOTHING
                    """,
                    cancellationToken);
                if (inserted == 0)
                {
                    continue;
                }

                earned++;
                await xp.GrantAsync(userId, XpReason.Achievement, achievement.Xp, XpLedger.AchievementPrefix + achievement.Id, activityId, cancellationToken);
                await notifications.AchievementAsync(userId, achievement.Code, achievement.Name, achievement.Xp, cancellationToken);
            }
        }

        return earned;
    }

    public async Task<int> EvaluateEveryoneAsync(CancellationToken cancellationToken)
    {
        var users = await db.UserStats.AsNoTracking().Select(s => s.UserId).ToListAsync(cancellationToken);
        var earned = 0;
        foreach (var userId in users)
        {
            earned += await EvaluateAsync(userId, activity: null, cancellationToken);
        }

        return earned;
    }

    public async Task<ProgressSnapshot?> SnapshotAsync(Guid userId, CurrentActivity? activity, CancellationToken cancellationToken)
    {
        var stats = await db.UserStats.AsNoTracking().SingleOrDefaultAsync(s => s.UserId == userId, cancellationToken);
        return stats is null
            ? null
            : new ProgressSnapshot(
                stats.TotalDistanceM, stats.TotalActivities, stats.ZonesConquered, stats.ZonesOwned, stats.TotalSteals,
                stats.CurrentStreakWeeks, stats.Level,
                activity?.DistanceM,
                activity is null ? null : TimeZoneInfo.ConvertTime(activity.StartedAt, GameCalendar.TimeZone).Hour);
    }
}
