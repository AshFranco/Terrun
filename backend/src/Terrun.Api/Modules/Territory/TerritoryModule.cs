using Terrun.Api.Jobs;
using Terrun.Api.Modules.Territory.Jobs;
using Terrun.Api.Modules.Territory.Services;

namespace Terrun.Api.Modules.Territory;

public static class TerritoryModule
{
    public static IServiceCollection AddTerritoryModule(this IServiceCollection services)
    {
        services.AddScoped<TerritoryLedger>();
        services.AddScoped<TerritoryQueryService>();
        services.AddScoped<NeighborhoodRulerLedger>();
        services.AddScoped<NeighborhoodQueryService>();
        services.AddScoped<NeighborhoodImportService>();
        services.AddScoped<IScheduledJob, NightlyOwnershipJob>();

        return services;
    }
}
