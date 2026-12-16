using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Domain.Activities;
using Terrun.Domain.Moderation;
using Terrun.Engine.Tracks;

namespace Terrun.Api.Modules.Activities.Processing;

// LLD §4.1 steps 1 and 3 (CTZ-31a): cleans the GPS signal with the engine, marks the discarded points and, when an
// anti-cheat rule is violated, leaves the activity in review with an activity_review for the moderators (MT-04).
// Registered together with the metrics stage of CTZ-31b, so no activity is ever processed without its metrics (D-36)
public sealed class CleaningStep(ProcessingSettings settings) : IActivityProcessingStep
{
    public const string InReviewReason = "anticheat";

    public int Order => 100;

    public async Task RunAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        var rules = await settings.CleaningRulesAsync(cancellationToken);
        var activity = context.Activity;
        var points = await settings.PointsAsync(activity.Id, cancellationToken);

        context.Points = points;
        var cleaning = TrackCleaner.Clean(points, rules);
        context.Cleaning = cleaning;
        await MarkDiscardedAsync(context, cleaning.Discarded, cancellationToken);

        // CTZ-77a (D-70): a moderator approved this activity, so the same violations no longer send it back to review
        var violations = AntiCheatJudge.Judge(cleaning, rules);
        if (violations.Count > 0 && !await IsApprovedAsync(context, cancellationToken))
        {
            activity.Status = ActivityStatus.InReview;
            activity.StatusReason = InReviewReason;
            context.IsEligibleForTerritory = false;
            context.Db.ActivityReviews.Add(new ActivityReview
            {
                Id = Guid.CreateVersion7(),
                ActivityId = activity.Id,
                ViolatedRules = JsonSerializer.Serialize(violations, JsonSerializerOptions.Web),
            });
        }
    }

    private static Task<bool> IsApprovedAsync(ActivityProcessingContext context, CancellationToken cancellationToken) =>
        context.Db.ActivityReviews.AnyAsync(r => r.ActivityId == context.Activity.Id && r.Status == ReviewStatus.Approved, cancellationToken);

    // One UPDATE per reason, inside the processing transaction; reprocessing an activity first clears the old marks
    private static async Task MarkDiscardedAsync(ActivityProcessingContext context, IReadOnlyList<DiscardedPoint> discarded, CancellationToken cancellationToken)
    {
        var activityId = context.Activity.Id;
        await context.Db.GpsPoints.Where(p => p.ActivityId == activityId && p.IsDiscarded)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.IsDiscarded, false).SetProperty(p => p.DiscardReason, (DiscardReason?)null), cancellationToken);

        foreach (var group in discarded.GroupBy(d => d.Reason))
        {
            var seqs = group.Select(d => d.Seq).ToList();
            var reason = ToDomain(group.Key);
            await context.Db.GpsPoints.Where(p => p.ActivityId == activityId && seqs.Contains(p.Seq))
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.IsDiscarded, true).SetProperty(p => p.DiscardReason, reason), cancellationToken);
        }
    }

    private static DiscardReason ToDomain(PointDiscardReason reason) => reason switch
    {
        PointDiscardReason.Accuracy => DiscardReason.Accuracy,
        PointDiscardReason.Timestamp => DiscardReason.Timestamp,
        PointDiscardReason.Jump => DiscardReason.Jump,
        _ => throw new ArgumentOutOfRangeException(nameof(reason), reason, null),
    };
}
