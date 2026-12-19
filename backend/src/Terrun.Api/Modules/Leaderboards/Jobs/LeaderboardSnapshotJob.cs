using Terrun.Api.Jobs;
using Terrun.Api.Modules.Leaderboards.Services;

namespace Terrun.Api.Modules.Leaderboards.Jobs;

// LLD §6 (CTZ-42, D-78): every day at 00:05 AST it saves the week or month that just closed (Monday and day 1), and any
// of the last ones a missed run left unsaved
public sealed class LeaderboardSnapshotJob(LeaderboardService leaderboards, ILogger<LeaderboardSnapshotJob> logger) : IScheduledJob
{
    public string Name => "leaderboard_snapshot";

    public string Cron => "5 0 * * *";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var rows = await leaderboards.SnapshotClosedPeriodsAsync(cancellationToken);
        logger.LogInformation("Saved {Rows} rows of closed rankings", rows);
    }
}
