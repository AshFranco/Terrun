using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Domain.Activities;
using Terrun.Domain.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §4.4 (RF-26, CTZ-70, D-47): the progress of a runner in each challenge they joined is recalculated from the data,
// so processing and deleting an activity always agree. An activity counts if it started inside the challenge window and
// after the runner joined. Reaching the goal sets completed_at once, pays the XP (reference challenge:<id>) and sends the
// alert; completing it is never undone
public sealed class ChallengeProgressService(TerrunDbContext db, XpLedger xp, NotificationWriter notifications, TimeProvider clock)
{
    public async Task RecalculateAsync(Guid userId, CurrentActivity? current, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var participations = await (
            from p in db.ChallengeParticipants.AsNoTracking()
            join c in db.Challenges.AsNoTracking() on p.ChallengeId equals c.Id
            where p.UserId == userId && p.CompletedAt == null && c.IsActive && c.StartsAt <= now
            select new { Participant = p, Challenge = c })
            .ToListAsync(cancellationToken);

        foreach (var (participant, challenge) in participations.Select(x => (x.Participant, x.Challenge)))
        {
            var progress = await ProgressAsync(userId, challenge, participant.JoinedAt, current, cancellationToken);
            var completed = progress >= challenge.Goal;
            await db.ChallengeParticipants
                .Where(p => p.ChallengeId == challenge.Id && p.UserId == userId)
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.Progress, progress), cancellationToken);
            if (!completed)
            {
                continue;
            }

            var marked = await db.ChallengeParticipants
                .Where(p => p.ChallengeId == challenge.Id && p.UserId == userId && p.CompletedAt == null)
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.CompletedAt, now), cancellationToken);
            if (marked == 1)
            {
                await xp.GrantAsync(userId, XpReason.Challenge, challenge.Xp, XpLedger.ChallengePrefix + challenge.Id, current?.Id, cancellationToken);
                await notifications.ChallengeCompletedAsync(userId, challenge.Id, challenge.Title, challenge.Xp, cancellationToken);
            }
        }
    }

    private async Task<decimal> ProgressAsync(Guid userId, Challenge challenge, DateTimeOffset joinedAt, CurrentActivity? current, CancellationToken cancellationToken)
    {
        var from = joinedAt > challenge.StartsAt ? joinedAt : challenge.StartsAt;
        var to = challenge.EndsAt;
        var currentCounts = current is not null && current.StartedAt >= from && current.StartedAt < to;
        var activities = db.Activities.AsNoTracking()
            .Where(a => a.UserId == userId && a.Status == ActivityStatus.Processed && a.StartedAt >= from && a.StartedAt < to
                && (current == null || a.Id != current.Id));

        switch (challenge.Metric)
        {
            case ChallengeMetric.DistanceM:
                var distance = await activities.SumAsync(a => a.DistanceM ?? 0, cancellationToken);
                return Math.Round(distance + (currentCounts ? (decimal)current!.DistanceM : 0), 2);
            case ChallengeMetric.Activities:
                return await activities.CountAsync(cancellationToken) + (currentCounts ? 1 : 0);
            case ChallengeMetric.ZonesConquered:
                return await db.Conquests.CountAsync(c => c.UserId == userId && c.ConqueredAt >= from && c.ConqueredAt < to, cancellationToken);
            case ChallengeMetric.ZonesOwned:
                return await db.UserStats.Where(s => s.UserId == userId).Select(s => s.ZonesOwned).SingleOrDefaultAsync(cancellationToken);
            default:
                throw new InvalidOperationException($"Unknown challenge metric {challenge.Metric}.");
        }
    }
}
