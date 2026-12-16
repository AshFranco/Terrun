using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Processing;
using Terrun.Api.Modules.Moderation.Contracts;
using Terrun.Domain.Activities;
using Terrun.Domain.Errors;
using Terrun.Domain.Moderation;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Moderation.Services;

// LLD §4.1 step 3 and §3.2 (M12, CTZ-77a, D-70): a moderator resolves the activities the anti-cheat left in review.
// Approving sends the activity back to pending, so the normal processor runs every stage again and this time it adds
// territory, XP and stats (CleaningStep does not reopen a review already approved). Rejecting leaves it rejected for good
public sealed class ActivityReviewService(TerrunDbContext db, ActivityQueue queue, TimeProvider clock)
{
    public async Task<IReadOnlyList<ReviewResponse>> ListAsync(ReviewListQuery query, CancellationToken cancellationToken)
    {
        var reviews = db.ActivityReviews.AsNoTracking().Where(r => r.Status == query.Status);

        // The queue is worked oldest first; a resolved list shows the latest decisions first
        reviews = query.Status == ReviewStatus.Pending
            ? reviews.OrderBy(r => r.CreatedAt).ThenBy(r => r.Id)
            : reviews.OrderByDescending(r => r.ResolvedAt).ThenBy(r => r.Id);

        var ids = await reviews.Select(r => r.Id).Take(query.Limit).ToListAsync(cancellationToken);
        var rows = await LoadAsync(ids, cancellationToken);
        return [.. ids.Select(id => rows[id])];
    }

    public async Task<ReviewResponse> ResolveAsync(Guid moderatorId, Guid reviewId, ResolveReviewRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        var activityId = await db.ActivityReviews.AsNoTracking()
            .Where(r => r.Id == reviewId)
            .Select(r => (Guid?)r.ActivityId)
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("The review does not exist.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        // Same order as the processor and the delete (activity first), so two of them never wait on each other
        var activity = await db.Activities
            .FromSql($"SELECT * FROM activity WHERE id = {activityId} FOR UPDATE")
            .SingleOrDefaultAsync(cancellationToken);
        var review = await db.ActivityReviews
            .FromSql($"SELECT * FROM activity_review WHERE id = {reviewId} FOR UPDATE")
            .SingleOrDefaultAsync(cancellationToken);
        if (activity is null || review is null)
        {
            throw new NotFoundException("The review does not exist.");
        }

        if (review.Status != ReviewStatus.Pending || activity.Status != ActivityStatus.InReview)
        {
            throw new ConflictException(ErrorCodes.ReviewAlreadyResolved, "The review was already resolved.");
        }

        var approve = request.Decision == ReviewDecision.Approve;
        review.Status = approve ? ReviewStatus.Approved : ReviewStatus.Rejected;
        review.ReviewerId = moderatorId;
        review.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        review.ResolvedAt = clock.GetUtcNow();

        if (approve)
        {
            // Back to the queue with fresh attempts; the anti-cheat reason no longer applies
            activity.Status = ActivityStatus.Pending;
            activity.StatusReason = null;
            activity.Attempts = 0;
        }
        else
        {
            // The reason stays anticheat: the app already explains it (LLD §3.3, GET /activities/{id})
            activity.Status = ActivityStatus.Rejected;
        }

        db.RecordReview(approve ? AuditTrail.ActivityReviewApproved : AuditTrail.ActivityReviewRejected, moderatorId, reviewId, activity.Id, ip);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // If the queue loses it, the hourly job still finds it pending (LLD §6)
        if (approve)
        {
            queue.Enqueue(activity.Id);
        }

        db.ChangeTracker.Clear();
        return (await LoadAsync([reviewId], cancellationToken))[reviewId];
    }

    private async Task<Dictionary<Guid, ReviewResponse>> LoadAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken)
    {
        var rows = await (
                from r in db.ActivityReviews.AsNoTracking()
                join a in db.Activities.AsNoTracking() on r.ActivityId equals a.Id
                join p in db.Profiles.AsNoTracking() on a.UserId equals p.UserId
                where ids.Contains(r.Id)
                select new
                {
                    Review = r,
                    Activity = new ReviewActivityResponse(
                        a.Id, a.UserId, p.Handle, a.Type, a.Status, a.StartedAt, a.EndedAt,
                        a.DistanceM, a.MovingTimeS, a.AvgPaceSPerKm, a.MaxSpeedMps),
                })
            .ToListAsync(cancellationToken);

        return rows.ToDictionary(
            row => row.Review.Id,
            row => new ReviewResponse(
                row.Review.Id,
                row.Review.Status,
                JsonSerializer.Deserialize<List<ViolatedRuleResponse>>(row.Review.ViolatedRules, JsonSerializerOptions.Web) ?? [],
                row.Activity,
                row.Review.ReviewerId,
                row.Review.Note,
                row.Review.CreatedAt,
                row.Review.ResolvedAt));
    }
}
