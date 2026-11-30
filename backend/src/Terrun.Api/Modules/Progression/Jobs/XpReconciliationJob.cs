using Terrun.Api.Jobs;
using Terrun.Api.Modules.Progression.Services;

namespace Terrun.Api.Modules.Progression.Jobs;

// CTZ-51 (D-44): once a day, after the nightly ownership job, pays the XP that is missing and fixes the levels. The first
// run pays everything earned before CTZ-51 existed. Safe to repeat: the unique references skip what was already paid
public sealed class XpReconciliationJob(XpLedger ledger, ILogger<XpReconciliationJob> logger) : IScheduledJob
{
    public string Name => "xp_reconciliation";

    public string Cron => "30 3 * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var paid = await ledger.ReconcileAsync(cancellationToken);
        logger.LogInformation("XP reconciliation paid {Grants} missing grants", paid);
    }
}
