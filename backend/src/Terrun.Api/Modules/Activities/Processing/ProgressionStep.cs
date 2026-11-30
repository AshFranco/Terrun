using Terrun.Api.Modules.Progression.Services;
using Terrun.Domain.Activities;
using Terrun.Domain.Progression;

namespace Terrun.Api.Modules.Activities.Processing;

// LLD §4.1 step 5 and §4.4 (CTZ-51): pays the XP of the valid distance and stores in activity.xp_earned everything this
// activity earned (distance, plus the conquests, dominions and steals the territory stage already paid), for P-09.
// An activity in review earns nothing until a moderator approves it. Streaks and achievements arrive with CTZ-70
public sealed class ProgressionStep(ProgressionSettings settings, XpLedger xp) : IActivityProcessingStep
{
    public int Order => 800;

    public async Task RunAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        var activity = context.Activity;
        if (activity.Status != ActivityStatus.Pending)
        {
            return;
        }

        var rules = await settings.XpRulesAsync(cancellationToken);
        await xp.GrantAsync(
            activity.UserId,
            XpReason.Distance,
            rules.ForDistance((double)(activity.DistanceM ?? 0)),
            XpLedger.ActivityPrefix + activity.Id,
            activity.Id,
            cancellationToken);
        activity.XpEarned = await xp.EarnedByActivityAsync(activity.Id, cancellationToken);
    }
}
