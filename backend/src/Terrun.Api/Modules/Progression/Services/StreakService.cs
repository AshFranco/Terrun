using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Platform;
using Terrun.Domain.Activities;
using Terrun.Engine.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §4.4 (RF-25, CTZ-70, D-47): the weekly streak is recalculated from the processed activities (game calendar, AST),
// so processing, deleting and the weekly StreakJob always agree
public sealed class StreakService(TerrunDbContext db, TimeProvider clock)
{
    public async Task RecalculateAsync(Guid userId, CurrentActivity? current, CancellationToken cancellationToken)
    {
        var starts = await db.Activities.AsNoTracking()
            .Where(a => a.UserId == userId && a.Status == ActivityStatus.Processed && (current == null || a.Id != current.Id))
            .Select(a => a.StartedAt)
            .ToListAsync(cancellationToken);
        if (current is not null)
        {
            starts.Add(current.StartedAt);
        }

        var (streak, longest) = StreakCalculator.Compute(starts.Select(GameCalendar.DayOf), GameCalendar.DayOf(clock.GetUtcNow()));
        await db.UserStats.Where(s => s.UserId == userId).ExecuteUpdateAsync(
            set => set.SetProperty(s => s.CurrentStreakWeeks, (short)streak).SetProperty(s => s.LongestStreakWeeks, (short)longest),
            cancellationToken);
    }

    // StreakJob: the runners whose streak may have broken because a whole week ended without activity
    public async Task<int> RecalculateActiveStreaksAsync(CancellationToken cancellationToken)
    {
        var users = await db.UserStats.AsNoTracking().Where(s => s.CurrentStreakWeeks > 0).Select(s => s.UserId).ToListAsync(cancellationToken);
        foreach (var userId in users)
        {
            await RecalculateAsync(userId, current: null, cancellationToken);
        }

        return users.Count;
    }
}
