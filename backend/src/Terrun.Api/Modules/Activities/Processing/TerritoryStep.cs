using Terrun.Api.Modules.Territory.Services;
using Terrun.Domain.Activities;
using Terrun.Engine.Territory;

namespace Terrun.Api.Modules.Activities.Processing;

// LLD §4.1 step 4 and §4.2 (CTZ-40): turns the valid legs of a processed activity into sub-cell visits, adds them to the
// runner's mask of each zone and records the zones conquered (5 of 7, for good). An activity in review or too short adds
// no territory (MT-05). The 30-day dominion (§4.3) arrives with CTZ-50 and the XP of a conquest with CTZ-51
public sealed class TerritoryStep(ProcessingSettings settings, TerritoryLedger ledger) : IActivityProcessingStep
{
    public int Order => 300;

    public async Task RunAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        var activity = context.Activity;
        if (!context.IsEligibleForTerritory || activity.Status != ActivityStatus.Pending)
        {
            return;
        }

        var cleaning = context.Cleaning
            ?? throw new InvalidOperationException("The territory stage needs the result of the cleaning stage.");
        var rules = await settings.TerritoryRulesAsync(cancellationToken);
        var cells = TerritoryTracer.Trace(context.Points, cleaning, rules);
        context.NewZones = await ledger.ApplyAsync(activity, cells, rules.ConquestThreshold, cancellationToken);

        // P-09 reads it from GET /activities/{id} (MT-07: newZones = 1)
        activity.NewZones = (short)context.NewZones.Count;
    }
}
