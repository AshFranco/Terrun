using Terrun.Api.Jobs;
using Terrun.Api.Modules.Identity.Services;

namespace Terrun.Api.Modules.Identity.Jobs;

// LLD §4.5 and §6 (#219, D-73): every hour, purge the accounts deleted since the last run, one transaction each, so the
// 24 hours promised by the Privacy Policy hold even if a few triggers are missed
public sealed class AccountDeletionJob(AccountDeletionService deletions) : IScheduledJob
{
    public string Name => "account_deletion";

    public string Cron => "0 * * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        foreach (var userId in await deletions.PendingAsync(cancellationToken))
        {
            await deletions.PurgeAsync(userId, cancellationToken);
        }
    }
}
