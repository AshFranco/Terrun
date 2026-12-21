using Terrun.Api.Modules.Clubs.Services;

namespace Terrun.Api.Modules.Clubs;

public static class ClubsModule
{
    public static IServiceCollection AddClubsModule(this IServiceCollection services)
    {
        services.AddScoped<ClubService>();
        return services;
    }
}
