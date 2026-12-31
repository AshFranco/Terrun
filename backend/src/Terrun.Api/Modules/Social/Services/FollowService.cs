using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Modules.Social.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Social;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Social.Services;

// LLD §3.2 (M6, #221; P-16, P-18, P-31): following, the requests of a private profile and blocking. Every write can be
// repeated: the second time changes nothing and notifies nobody
public sealed class FollowService(TerrunDbContext db, RunnerDirectory runners, NotificationWriter notifications, TimeProvider clock)
{
    public async Task<FollowResponse> FollowAsync(Guid userId, Guid targetId, CancellationToken cancellationToken)
    {
        EnsureNotSelf(userId, targetId, "You cannot follow yourself.");
        await runners.EnsureVisibleAsync(userId, targetId, cancellationToken);
        var isPrivate = await db.Profiles.AsNoTracking().Where(p => p.UserId == targetId).Select(p => p.IsPrivate).SingleAsync(cancellationToken);
        var status = isPrivate ? FollowStatus.Pending : FollowStatus.Accepted;
        var now = clock.GetUtcNow();
        DateTimeOffset? acceptedAt = isPrivate ? null : now;

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var inserted = await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO follow (follower_id, followee_id, status, created_at, accepted_at)
            VALUES ({userId}, {targetId}, {status}, {now}, {acceptedAt})
            ON CONFLICT DO NOTHING
            """,
            cancellationToken);
        if (inserted == 1)
        {
            await notifications.FollowAsync(targetId, userId, isRequest: isPrivate, cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return new FollowResponse(await db.Follows.AsNoTracking()
            .Where(f => f.FollowerId == userId && f.FolloweeId == targetId)
            .Select(f => f.Status)
            .SingleAsync(cancellationToken));
    }

    public Task UnfollowAsync(Guid userId, Guid targetId, CancellationToken cancellationToken) =>
        db.Follows.Where(f => f.FollowerId == userId && f.FolloweeId == targetId).ExecuteDeleteAsync(cancellationToken);

    public Task<RunnerPage> FollowersAsync(Guid viewerId, Guid userId, SocialPageQuery query, CancellationToken cancellationToken) =>
        ListAsync(viewerId, userId, f => f.FolloweeId == userId && f.Status == FollowStatus.Accepted, f => f.FollowerId, query, cancellationToken);

    public Task<RunnerPage> FollowingAsync(Guid viewerId, Guid userId, SocialPageQuery query, CancellationToken cancellationToken) =>
        ListAsync(viewerId, userId, f => f.FollowerId == userId && f.Status == FollowStatus.Accepted, f => f.FolloweeId, query, cancellationToken);

    public Task<RunnerPage> RequestsAsync(Guid userId, SocialPageQuery query, CancellationToken cancellationToken) =>
        ListAsync(userId, userId, f => f.FolloweeId == userId && f.Status == FollowStatus.Pending, f => f.FollowerId, query, cancellationToken);

    public async Task AcceptAsync(Guid userId, Guid followerId, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var accepted = await db.Follows
            .Where(f => f.FollowerId == followerId && f.FolloweeId == userId && f.Status == FollowStatus.Pending)
            .ExecuteUpdateAsync(set => set.SetProperty(f => f.Status, FollowStatus.Accepted).SetProperty(f => f.AcceptedAt, now), cancellationToken);
        if (accepted == 0 && !await db.Follows.AnyAsync(f => f.FollowerId == followerId && f.FolloweeId == userId, cancellationToken))
        {
            throw RequestNotFound();
        }
    }

    public async Task RejectAsync(Guid userId, Guid followerId, CancellationToken cancellationToken)
    {
        if (await db.Follows.Where(f => f.FollowerId == followerId && f.FolloweeId == userId && f.Status == FollowStatus.Pending).ExecuteDeleteAsync(cancellationToken) == 0)
        {
            throw RequestNotFound();
        }
    }

    // LLD §2.3: blocking ends the following in both directions
    public async Task BlockAsync(Guid userId, Guid targetId, CancellationToken cancellationToken)
    {
        EnsureNotSelf(userId, targetId, "You cannot block yourself.");

        // Not EnsureVisibleAsync: whoever was blocked first can still block back, and blocking again is harmless
        if (!await db.Profiles.AnyAsync(p => p.UserId == targetId, cancellationToken))
        {
            throw new NotFoundException("The runner does not exist.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"INSERT INTO user_block (blocker_id, blocked_id, created_at) VALUES ({userId}, {targetId}, {clock.GetUtcNow()}) ON CONFLICT DO NOTHING",
            cancellationToken);
        await db.Follows
            .Where(f => (f.FollowerId == userId && f.FolloweeId == targetId) || (f.FollowerId == targetId && f.FolloweeId == userId))
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public Task UnblockAsync(Guid userId, Guid targetId, CancellationToken cancellationToken) =>
        db.UserBlocks.Where(b => b.BlockerId == userId && b.BlockedId == targetId).ExecuteDeleteAsync(cancellationToken);

    // P-31: only the ones the caller blocked; being blocked by someone is never revealed
    public async Task<IReadOnlyList<RunnerSummaryResponse>> BlockedAsync(Guid userId, CancellationToken cancellationToken)
    {
        var ids = await db.UserBlocks.AsNoTracking().Where(b => b.BlockerId == userId).OrderByDescending(b => b.CreatedAt).Select(b => b.BlockedId).ToListAsync(cancellationToken);
        var summaries = await runners.SummariesAsync(userId, ids, cancellationToken);
        return [.. ids.Where(summaries.ContainsKey).Select(id => summaries[id])];
    }

    // The lists of a private profile are empty for whoever does not follow it, like its medals (D-46)
    private async Task<RunnerPage> ListAsync(
        Guid viewerId,
        Guid userId,
        Expression<Func<Follow, bool>> filter,
        Expression<Func<Follow, Guid>> other,
        SocialPageQuery query,
        CancellationToken cancellationToken)
    {
        await runners.EnsureVisibleAsync(viewerId, userId, cancellationToken);
        if (!await runners.CanSeeDetailsAsync(viewerId, userId, cancellationToken))
        {
            return new RunnerPage([], null);
        }

        var visible = runners.VisibleRunners(viewerId).Select(p => p.UserId);
        var rows = db.Follows.AsNoTracking().Where(filter)
            .Join(visible, other, id => id, (f, id) => new { f.CreatedAt, Id = id });
        if (query.Cursor is not null && ActivityCursor.TryParse(query.Cursor, out var cursor))
        {
            rows = rows.Where(r => r.CreatedAt < cursor.StartedAt || (r.CreatedAt == cursor.StartedAt && r.Id < cursor.Id));
        }

        var page = await rows.OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id).Take(query.Limit + 1).ToListAsync(cancellationToken);
        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;
        var summaries = await runners.SummariesAsync(viewerId, [.. items.Select(i => i.Id)], cancellationToken);
        return new RunnerPage([.. items.Select(i => summaries[i.Id])], hasMore ? new ActivityCursor(items[^1].CreatedAt, items[^1].Id).Encode() : null);
    }

    private static void EnsureNotSelf(Guid userId, Guid targetId, string message)
    {
        if (userId == targetId)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, message);
        }
    }

    private static NotFoundException RequestNotFound() => new("There is no follow request from that runner.");
}
