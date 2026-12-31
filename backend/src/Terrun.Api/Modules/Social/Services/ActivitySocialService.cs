using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Api.Modules.Activities.Services;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Modules.Social.Contracts;
using Terrun.Domain.Activities;
using Terrun.Domain.Errors;
using Terrun.Domain.Social;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Social.Services;

// LLD §3.2 (M6, #221; P-11): kudos and comments of the activities the caller can see. An activity they cannot see answers
// 404 (§7.2), and nobody reads the comments or kudos of someone they are separated from by a block
public sealed class ActivitySocialService(TerrunDbContext db, RunnerDirectory runners, NotificationWriter notifications, TimeProvider clock)
{
    public async Task GiveKudosAsync(Guid userId, Guid activityId, CancellationToken cancellationToken)
    {
        var ownerId = await OwnerOfVisibleAsync(userId, activityId, cancellationToken);
        if (ownerId == userId)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "You cannot give kudos to your own activity.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var inserted = await db.Database.ExecuteSqlAsync(
            $"INSERT INTO kudos (activity_id, user_id, created_at) VALUES ({activityId}, {userId}, {clock.GetUtcNow()}) ON CONFLICT DO NOTHING",
            cancellationToken);
        if (inserted == 1)
        {
            await notifications.KudosAsync(ownerId, userId, activityId, cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
    }

    public Task RemoveKudosAsync(Guid userId, Guid activityId, CancellationToken cancellationToken) =>
        db.Kudos.Where(k => k.ActivityId == activityId && k.UserId == userId).ExecuteDeleteAsync(cancellationToken);

    public async Task<RunnerPage> ListKudosAsync(Guid viewerId, Guid activityId, SocialPageQuery query, CancellationToken cancellationToken)
    {
        await OwnerOfVisibleAsync(viewerId, activityId, cancellationToken);
        var visible = runners.VisibleRunners(viewerId).Select(p => p.UserId);
        var kudos = db.Kudos.AsNoTracking().Where(k => k.ActivityId == activityId && visible.Contains(k.UserId));
        if (query.Cursor is not null && ActivityCursor.TryParse(query.Cursor, out var cursor))
        {
            kudos = kudos.Where(k => k.CreatedAt < cursor.StartedAt || (k.CreatedAt == cursor.StartedAt && k.UserId < cursor.Id));
        }

        var page = await kudos.OrderByDescending(k => k.CreatedAt).ThenByDescending(k => k.UserId).Take(query.Limit + 1).ToListAsync(cancellationToken);
        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;
        var summaries = await runners.SummariesAsync(viewerId, [.. items.Select(k => k.UserId)], cancellationToken);
        return new RunnerPage([.. items.Select(k => summaries[k.UserId])], hasMore ? new ActivityCursor(items[^1].CreatedAt, items[^1].UserId).Encode() : null);
    }

    public async Task<CommentResponse> CommentAsync(Guid userId, Guid activityId, CreateCommentRequest request, CancellationToken cancellationToken)
    {
        var ownerId = await OwnerOfVisibleAsync(userId, activityId, cancellationToken);
        var comment = new Comment { Id = Guid.CreateVersion7(), ActivityId = activityId, UserId = userId, Body = request.Body.Trim() };
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        db.Comments.Add(comment);
        await db.SaveChangesAsync(cancellationToken);
        if (ownerId != userId)
        {
            await notifications.CommentAsync(ownerId, userId, activityId, comment.Id, comment.Body, cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        var author = (await runners.SummariesAsync(userId, [userId], cancellationToken))[userId];
        return new CommentResponse(comment.Id, author, comment.Body, comment.CreatedAt, CanDelete: true);
    }

    public async Task<CommentPage> ListCommentsAsync(Guid viewerId, Guid activityId, SocialPageQuery query, CancellationToken cancellationToken)
    {
        var ownerId = await OwnerOfVisibleAsync(viewerId, activityId, cancellationToken);
        var visible = runners.VisibleRunners(viewerId).Select(p => p.UserId);
        var comments = db.Comments.AsNoTracking().Where(c => c.ActivityId == activityId && c.DeletedAt == null && visible.Contains(c.UserId));
        if (query.Cursor is not null && ActivityCursor.TryParse(query.Cursor, out var cursor))
        {
            comments = comments.Where(c => c.CreatedAt < cursor.StartedAt || (c.CreatedAt == cursor.StartedAt && c.Id < cursor.Id));
        }

        var page = await comments.OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.Id).Take(query.Limit + 1).ToListAsync(cancellationToken);
        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;
        var summaries = await runners.SummariesAsync(viewerId, [.. items.Select(c => c.UserId).Distinct()], cancellationToken);
        return new CommentPage(
            [.. items.Select(c => new CommentResponse(c.Id, summaries[c.UserId], c.Body, c.CreatedAt, viewerId == c.UserId || viewerId == ownerId))],
            hasMore ? new ActivityCursor(items[^1].CreatedAt, items[^1].Id).Encode() : null);
    }

    // The author or the owner of the activity; anyone else who can see it gets 403
    public async Task DeleteCommentAsync(Guid userId, Guid commentId, CancellationToken cancellationToken)
    {
        var comment = await db.Comments.AsNoTracking().SingleOrDefaultAsync(c => c.Id == commentId && c.DeletedAt == null, cancellationToken)
            ?? throw CommentNotFound();
        if (comment.UserId != userId)
        {
            var ownerId = await FindOwnerOfVisibleAsync(userId, comment.ActivityId, cancellationToken) ?? throw CommentNotFound();
            if (ownerId != userId)
            {
                throw new ForbiddenException(ErrorCodes.Forbidden, "Only its author or the owner of the activity can delete a comment.");
            }
        }

        var now = clock.GetUtcNow();
        await db.Comments.Where(c => c.Id == commentId && c.DeletedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.DeletedAt, now), cancellationToken);
    }

    private async Task<Guid> OwnerOfVisibleAsync(Guid viewerId, Guid activityId, CancellationToken cancellationToken) =>
        await FindOwnerOfVisibleAsync(viewerId, activityId, cancellationToken)
            ?? throw new NotFoundException("The activity does not exist or is not visible to you.");

    // Social life starts when the activity is processed, also for its owner
    private Task<Guid?> FindOwnerOfVisibleAsync(Guid viewerId, Guid activityId, CancellationToken cancellationToken) =>
        db.Activities.AsNoTracking()
            .Where(ActivityVisibility.VisibleTo(viewerId, db))
            .Where(a => a.Id == activityId && a.Status == ActivityStatus.Processed)
            .Select(a => (Guid?)a.UserId)
            .SingleOrDefaultAsync(cancellationToken);

    private static NotFoundException CommentNotFound() => new("The comment does not exist.");
}
