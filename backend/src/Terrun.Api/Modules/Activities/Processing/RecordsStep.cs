using Terrun.Api.Modules.Activities.Services;
using Terrun.Domain.Activities;

namespace Terrun.Api.Modules.Activities.Processing;

// CTZ-75 (MT-16): personal records. An activity in review sets none until a moderator approves it, as in StatsStep
public sealed class RecordsStep(PersonalRecordService records) : IActivityProcessingStep
{
    public int Order => 920;

    public async Task RunAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        if (context.Activity.Status != ActivityStatus.Pending)
        {
            return;
        }

        await Platform.RunnerLock.AcquireAsync(context.Db, context.Activity.UserId, cancellationToken);
        await records.ApplyAsync(context, cancellationToken);
    }
}
