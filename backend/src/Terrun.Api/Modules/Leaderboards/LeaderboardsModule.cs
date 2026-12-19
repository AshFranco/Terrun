using Terrun.Api.Jobs;
using Terrun.Api.Modules.Leaderboards.Jobs;
using Terrun.Api.Modules.Leaderboards.Services;

namespace Terrun.Api.Modules.Leaderboards;

public static class LeaderboardsModule
{
    public static IServiceCollection AddLeaderboardsModule(this IServiceCollection services)
    {
        services.AddScoped<LeaderboardService>();
        services.AddScoped<IScheduledJob, LeaderboardSnapshotJob>();
        return services;
    }
}
