using Terrun.Api.Modules.Moderation.Services;

namespace Terrun.Api.Modules.Moderation;

public static class ModerationModule
{
    // Values of the role claim (AccessTokenIssuer writes the UserRole in snake_case)
    public const string StaffRoles = "moderator,admin";

    public const string AdminRole = "admin";

    public static IServiceCollection AddModerationModule(this IServiceCollection services)
    {
        services.AddScoped<ActivityReviewService>();
        services.AddScoped<UserModerationService>();
        services.AddScoped<ReportService>();
        return services;
    }
}
