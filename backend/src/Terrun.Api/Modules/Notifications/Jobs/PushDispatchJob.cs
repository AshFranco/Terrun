using Terrun.Api.Jobs;
using Terrun.Api.Modules.Notifications.Services;

namespace Terrun.Api.Modules.Notifications.Jobs;

// LLD §6 (CTZ-62): in every hourly run, sends the pushes still pending (the retries; the first try happens right after
// each processed activity) and checks the receipts of the ones sent before, deactivating dead tokens (D-45)
public sealed class PushDispatchJob(PushDispatcher dispatcher, ILogger<PushDispatchJob> logger) : IScheduledJob
{
    public string Name => "push_dispatch";

    public string Cron => "0 * * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var sent = await dispatcher.DispatchPendingAsync(cancellationToken);
        var deactivated = await dispatcher.CheckReceiptsAsync(cancellationToken);
        logger.LogInformation("Push dispatch finished {Notifications} notifications and deactivated {Devices} devices", sent, deactivated);
    }
}
