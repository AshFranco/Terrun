using Terrun.Api.Jobs;
using Terrun.Api.Modules.Territory.Services;

namespace Terrun.Api.Modules.Territory.Jobs;

// LLD §4.3 and §6 (CTZ-50): first run after 03:00 AST. Recalculates the zones with an owner, so the territory that is
// not defended is lost when its points leave the 30-day window (MT-12). Safe to repeat: a second run changes nothing
public sealed class NightlyOwnershipJob(TerritoryLedger ledger, ILogger<NightlyOwnershipJob> logger) : IScheduledJob
{
    public string Name => "nightly_ownership";

    public string Cron => "0 3 * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var zones = await ledger.RecalculateOwnedZonesAsync(cancellationToken);
        logger.LogInformation("Recalculated the ownership of {Zones} owned zones", zones);
    }
}
