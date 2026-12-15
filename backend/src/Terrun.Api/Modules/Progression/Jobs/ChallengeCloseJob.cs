using Terrun.Api.Jobs;
using Terrun.Api.Modules.Progression.Services;

namespace Terrun.Api.Modules.Progression.Jobs;

// LLD §6 (CTZ-70, D-47): every hourly run closes the challenges whose window ended and opens the next edition of the
// recurring ones
public sealed class ChallengeCloseJob(ChallengeService challenges, ILogger<ChallengeCloseJob> logger) : IScheduledJob
{
    public string Name => "challenge_close";

    public string Cron => "0 * * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var closed = await challenges.CloseAndRenewAsync(cancellationToken);
        logger.LogInformation("Closed {Challenges} challenges", closed);
    }
}
