using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Contracts;
using Terrun.Domain.Errors;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Notifications.Services;

// LLD §3.2 (M10, P-27, CTZ-65): the runner's inbox. Every query filters by the runner in SQL (§7.2): someone else's
// notification answers 404, the same as one that does not exist
public sealed class NotificationInbox(TerrunDbContext db, TimeProvider clock)
{
    public async Task<NotificationPage> ListAsync(Guid userId, NotificationListQuery query, CancellationToken cancellationToken)
    {
        var notifications = db.Notifications.AsNoTracking().Where(n => n.UserId == userId);
        if (query.Cursor is not null && NotificationCursor.TryParse(query.Cursor, out var cursor))
        {
            notifications = notifications.Where(n => n.CreatedAt < cursor.CreatedAt || (n.CreatedAt == cursor.CreatedAt && n.Id < cursor.Id));
        }

        var page = await notifications
            .OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
            .Take(query.Limit + 1)
            .ToListAsync(cancellationToken);
        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;
        return new NotificationPage(
            [.. items.Select(n => new NotificationResponse(
                n.Id, n.Type, n.Title, n.Body,
                JsonSerializer.Deserialize<Dictionary<string, string>>(n.Data) ?? [],
                n.ReadAt, n.CreatedAt))],
            hasMore ? new NotificationCursor(items[^1].CreatedAt, items[^1].Id).Encode() : null);
    }

    public async Task<UnreadCountResponse> UnreadCountAsync(Guid userId, CancellationToken cancellationToken) =>
        new(await db.Notifications.CountAsync(n => n.UserId == userId && n.ReadAt == null, cancellationToken));

    // Idempotent: reading it again keeps the first read_at
    public async Task MarkReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var exists = await db.Notifications.AnyAsync(n => n.Id == notificationId && n.UserId == userId, cancellationToken);
        if (!exists)
        {
            throw new NotFoundException("The notification does not exist.");
        }

        await db.Notifications.Where(n => n.Id == notificationId && n.UserId == userId && n.ReadAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(n => n.ReadAt, now), cancellationToken);
    }

    public async Task MarkAllReadAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        await db.Notifications.Where(n => n.UserId == userId && n.ReadAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(n => n.ReadAt, now), cancellationToken);
    }
}
