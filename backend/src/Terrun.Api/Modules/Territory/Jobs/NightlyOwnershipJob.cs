using Terrun.Api.Jobs;
using Terrun.Api.Modules.Territory.Services;

namespace Terrun.Api.Modules.Territory.Jobs;

// LLD §4.3 and §6 (CTZ-50): first run after 03:00 AST. Recalculates the zones with an owner, so the territory that is
// not defended is lost when its points leave the 30-day window (MT-12), then the crown of every neighborhood (CTZ-94).
// Safe to repeat: a second run changes nothing
public sealed class NightlyOwnershipJob(TerritoryLedger ledger, NeighborhoodRulerLedger rulers, ILogger<NightlyOwnershipJob> logger) : IScheduledJob
{
    public string Name => "nightly_ownership";

    public string Cron => "0 3 * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var zones = await ledger.RecalculateOwnedZonesAsync(cancellationToken);
        logger.LogInformation("Recalculated the ownership of {Zones} owned zones", zones);

        // CTZ-94: the crowns too, in case one did not move with a zone (the first one after loading the neighborhoods)
        var neighborhoods = await rulers.RecalculateAllAsync(cancellationToken);
        logger.LogInformation("Recalculated the ruler of {Neighborhoods} neighborhoods", neighborhoods);
    }
}
