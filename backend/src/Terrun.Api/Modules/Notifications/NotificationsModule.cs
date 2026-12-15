using Terrun.Api.Jobs;
using Terrun.Api.Modules.Notifications.Jobs;
using Terrun.Api.Modules.Notifications.Push;
using Terrun.Api.Modules.Notifications.Services;

namespace Terrun.Api.Modules.Notifications;

public static class NotificationsModule
{
    public static WebApplicationBuilder AddNotificationsModule(this WebApplicationBuilder builder)
    {
        builder.Services.Configure<ExpoOptions>(builder.Configuration.GetSection(ExpoOptions.SectionName));
        builder.Services.AddHttpClient<IPushSender, ExpoPushSender>(http => http.Timeout = TimeSpan.FromSeconds(30));
        builder.Services.AddScoped<NotificationWriter>();
        builder.Services.AddScoped<NotificationInbox>();
        builder.Services.AddScoped<DeviceRegistry>();
        builder.Services.AddScoped<PushDispatcher>();
        builder.Services.AddScoped<IScheduledJob, PushDispatchJob>();

        return builder;
    }
}
