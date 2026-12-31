using Terrun.Api.Modules.Social.Services;

namespace Terrun.Api.Modules.Social;

public static class SocialModule
{
    public static IServiceCollection AddSocialModule(this IServiceCollection services)
    {
        services.AddScoped<RunnerDirectory>();
        services.AddScoped<FollowService>();
        services.AddScoped<ActivitySocialService>();
        return services;
    }
}
