using Terrun.Api.Modules.Equipment.Services;
using Terrun.Domain.Activities;

namespace Terrun.Api.Modules.Activities.Processing;

// CTZ-75 (LLD §2.3, M4): the shoe of a processed activity adds its distance
public sealed class ShoeStep : IActivityProcessingStep
{
    public int Order => 910;

    public async Task RunAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        var activity = context.Activity;
        if (activity.Status == ActivityStatus.Pending && activity.ShoeId is { } shoeId)
        {
            // The activity becomes processed only when the transaction ends, so its distance is not in the sum yet
            await ShoeMileage.RecalculateAsync(context.Db, [shoeId], cancellationToken, activity.DistanceM ?? 0);
        }
    }
}
