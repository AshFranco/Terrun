using Terrun.Api.Modules.Progression.Services;
using Terrun.Domain.Activities;

namespace Terrun.Api.Modules.Activities.Processing;

// LLD §4.1 step 5 and §4.4 (CTZ-70): after the totals of StatsStep, updates the weekly streak, the progress of the
// challenges the runner joined and the medals; then stores in activity.xp_earned everything this activity earned
// (distance, territory, medals and challenges) for P-09
public sealed class GamificationStep(
    Infrastructure.Persistence.TerrunDbContext db,
    StreakService streaks,
    ChallengeProgressService challenges,
    AchievementService achievements,
    XpLedger xp) : IActivityProcessingStep
{
    public int Order => 950;

    public async Task RunAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        var activity = context.Activity;
        if (activity.Status != ActivityStatus.Pending)
        {
            return;
        }

        // Two activities of the same runner processed at once must not unlock the same medal or complete the same challenge
        // twice; an activity without territory did not take this lock in TerritoryStep
        await Platform.RunnerLock.AcquireAsync(db, activity.UserId, cancellationToken);
        var current = new CurrentActivity(activity.Id, activity.StartedAt, (double)(activity.DistanceM ?? 0));
        await streaks.RecalculateAsync(activity.UserId, current, cancellationToken);
        await challenges.RecalculateAsync(activity.UserId, current, cancellationToken);
        await achievements.EvaluateAsync(activity.UserId, current, cancellationToken);
        activity.XpEarned = await xp.EarnedByActivityAsync(activity.Id, cancellationToken);
    }
}
