using Terrun.Api.Modules.Equipment.Services;

namespace Terrun.Api.Modules.Equipment;

public static class EquipmentModule
{
    public static IServiceCollection AddEquipmentModule(this IServiceCollection services)
    {
        services.AddScoped<ShoeService>();
        return services;
    }
}
