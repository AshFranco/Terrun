using Terrun.Api.Jobs;
using Terrun.Api.Modules.Activities.Processing;
using Terrun.Api.Modules.Activities.Services;

namespace Terrun.Api.Modules.Activities;

public static class ActivitiesModule
{
    public static IServiceCollection AddActivitiesModule(this IServiceCollection services)
    {
        services.AddScoped<ActivityUploadService>();
        services.AddScoped<ActivityQueryService>();
        services.AddScoped<ActivityEditService>();
        services.AddScoped<PersonalRecordService>();

        // LLD §4.1 and §6. The cleaning and the metrics go live together, so no activity is processed without its
        // metrics (D-36); territory goes live with CTZ-40 (D-40) and the progression adds its stages later
        services.AddScoped<ProcessingSettings>();
        services.AddScoped<IActivityProcessingStep, CleaningStep>();
        services.AddScoped<IActivityProcessingStep, MetricsStep>();
        services.AddScoped<IActivityProcessingStep, TerritoryStep>();
        services.AddScoped<IActivityProcessingStep, ProgressionStep>();
        services.AddScoped<IActivityProcessingStep, StatsStep>();
        services.AddScoped<IActivityProcessingStep, ShoeStep>();
        services.AddScoped<IActivityProcessingStep, RecordsStep>();
        services.AddScoped<IActivityProcessingStep, GamificationStep>();
        services.AddSingleton<ActivityQueue>();
        services.AddScoped<ActivityProcessor>();
        services.AddScoped<IScheduledJob, ActivityProcessorJob>();
        services.AddHostedService<ActivityQueueWorker>();

        return services;
    }
}
