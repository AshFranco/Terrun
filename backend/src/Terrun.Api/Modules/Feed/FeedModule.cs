using Terrun.Api.Modules.Feed.Services;

namespace Terrun.Api.Modules.Feed;

public static class FeedModule
{
    public static IServiceCollection AddFeedModule(this IServiceCollection services)
    {
        services.AddScoped<FeedService>();

        return services;
    }
}
