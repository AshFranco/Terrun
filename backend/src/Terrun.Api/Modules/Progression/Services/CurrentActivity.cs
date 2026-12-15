namespace Terrun.Api.Modules.Progression.Services;

// The activity being processed: it is still pending inside the processing transaction and its metrics may not be saved
// yet, so the services that count activities receive it explicitly
public sealed record CurrentActivity(Guid Id, DateTimeOffset StartedAt, double DistanceM);
