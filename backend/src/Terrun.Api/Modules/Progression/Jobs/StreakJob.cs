using Terrun.Api.Jobs;
using Terrun.Api.Modules.Progression.Services;

namespace Terrun.Api.Modules.Progression.Jobs;

// LLD §6 (CTZ-70): first run after Monday 00:10 AST closes the week and breaks the streaks of the runners who did not run
public sealed class StreakJob(StreakService streaks, ILogger<StreakJob> logger) : IScheduledJob
{
    public string Name => "streak";

    public string Cron => "10 0 * * 1";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var runners = await streaks.RecalculateActiveStreaksAsync(cancellationToken);
        logger.LogInformation("Recalculated the streak of {Runners} runners", runners);
    }
}
