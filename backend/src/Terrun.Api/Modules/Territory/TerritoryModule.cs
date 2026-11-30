using Terrun.Api.Modules.Territory.Services;

namespace Terrun.Api.Modules.Territory;

public static class TerritoryModule
{
    public static IServiceCollection AddTerritoryModule(this IServiceCollection services)
    {
        services.AddScoped<TerritoryLedger>();
        services.AddScoped<TerritoryQueryService>();

        return services;
    }
}
