using Terrun.Api.Jobs;
using Terrun.Api.Modules.Progression.Jobs;
using Terrun.Api.Modules.Progression.Services;

namespace Terrun.Api.Modules.Progression;

public static class ProgressionModule
{
    public static IServiceCollection AddProgressionModule(this IServiceCollection services)
    {
        services.AddScoped<ProgressionSettings>();
        services.AddScoped<XpLedger>();
        services.AddScoped<XpQueryService>();
        services.AddScoped<IScheduledJob, XpReconciliationJob>();
        services.AddScoped<StreakService>();
        services.AddScoped<AchievementService>();
        services.AddScoped<AchievementQueryService>();
        services.AddScoped<ChallengeProgressService>();
        services.AddScoped<ChallengeService>();
        services.AddScoped<AdminCatalogService>();
        services.AddScoped<IScheduledJob, StreakJob>();
        services.AddScoped<IScheduledJob, ChallengeCloseJob>();

        return services;
    }
}
