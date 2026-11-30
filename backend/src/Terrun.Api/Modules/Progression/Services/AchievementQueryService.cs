using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Domain.Activities;
using Terrun.Domain.Errors;
using Terrun.Engine.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

public sealed class AchievementQueryService(TerrunDbContext db, AchievementService achievements)
{
    // P-24: the whole active catalog with the runner's state. For "a single activity of N km" the bar shows their longest
    // activity so far
    public async Task<IReadOnlyList<AchievementResponse>> CatalogAsync(Guid userId, CancellationToken cancellationToken)
    {
        var snapshot = await achievements.SnapshotAsync(userId, activity: null, cancellationToken);
        var longest = await db.Activities.AsNoTracking()
            .Where(a => a.UserId == userId && a.Status == ActivityStatus.Processed)
            .MaxAsync(a => a.DistanceM, cancellationToken);
        if (snapshot is not null)
        {
            snapshot = snapshot with { ActivityDistanceM = (double?)longest };
        }

        var earned = await db.UserAchievements.AsNoTracking().Where(u => u.UserId == userId)
            .ToDictionaryAsync(u => u.AchievementId, u => u.EarnedAt, cancellationToken);
        var catalog = await db.Achievements.AsNoTracking().Where(a => a.IsActive).OrderBy(a => a.SortOrder).ToListAsync(cancellationToken);

        return [.. catalog.Select(a =>
        {
            var rule = AchievementRule.Parse(a.Rule);
            var isEarned = earned.TryGetValue(a.Id, out var earnedAt);
            var progress = snapshot is null ? null : rule.Value(snapshot);
            return new AchievementResponse(
                a.Code, a.Name, a.Description, a.Icon, a.Category, a.Xp, isEarned, isEarned ? earnedAt : null,
                progress is { } value ? Math.Min(value, rule.Threshold) : null, rule.Threshold);
        })];
    }

    // P-16: medals of another runner. A private profile shows only name, photo and level to others (§7.2, D-46)
    public async Task<IReadOnlyList<EarnedAchievementResponse>> EarnedByAsync(Guid viewerId, Guid userId, CancellationToken cancellationToken)
    {
        var profile = await db.Profiles.AsNoTracking().Where(p => p.UserId == userId).Select(p => new { p.IsPrivate }).SingleOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("The runner does not exist.");
        if (profile.IsPrivate && viewerId != userId)
        {
            return [];
        }

        return await (
            from u in db.UserAchievements.AsNoTracking()
            join a in db.Achievements.AsNoTracking() on u.AchievementId equals a.Id
            where u.UserId == userId
            orderby u.EarnedAt descending
            select new EarnedAchievementResponse(a.Code, a.Name, a.Icon, a.Category, u.EarnedAt))
            .ToListAsync(cancellationToken);
    }
}
