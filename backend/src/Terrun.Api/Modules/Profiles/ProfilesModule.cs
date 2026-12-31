using Terrun.Api.Modules.Profiles.Photos;
using Terrun.Api.Modules.Profiles.Services;

namespace Terrun.Api.Modules.Profiles;

public static class ProfilesModule
{
    public static IServiceCollection AddProfilesModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<ProfileService>();
        services.AddScoped<ProfilePhotoService>();
        services.AddScoped<PrivacyZoneService>();

        // CTZ-105: R2 when its four keys are set; otherwise the photo endpoints answer 503 (QA until the account exists)
        var r2 = configuration.GetSection(R2Options.SectionName);
        services.Configure<R2Options>(r2);
        services.Configure<PhotoOptions>(configuration.GetSection(PhotoOptions.SectionName));
        if (r2.Get<R2Options>() is { IsConfigured: true })
        {
            services.AddHttpClient<IPhotoStorage, R2PhotoStorage>(http => http.Timeout = TimeSpan.FromSeconds(15));
        }
        else
        {
            services.AddSingleton<IPhotoStorage, UnconfiguredPhotoStorage>();
        }

        return services;
    }
}
