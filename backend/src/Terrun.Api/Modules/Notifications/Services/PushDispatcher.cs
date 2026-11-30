using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Push;
using Terrun.Domain.Notifications;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Notifications.Services;

// LLD §6 (CTZ-62, D-45): sends the notifications whose push is pending, in batches, after each processed activity and in
// every hourly run. The rows of a batch stay locked (FOR UPDATE SKIP LOCKED) while they are sent, so two dispatchers never
// send the same notification. A notification is done when at least one device accepted it, when every device was
// unregistered, when the runner turned that kind of alert off, or when they have no device; otherwise it is retried up to
// MaxAttempts times
public sealed class PushDispatcher(TerrunDbContext db, IPushSender sender, TimeProvider clock, ILogger<PushDispatcher> logger)
{
    public const int MaxAttempts = 5;
    private const int _batch = 100;

    public async Task<int> DispatchPendingAsync(CancellationToken cancellationToken)
    {
        var done = 0;
        while (true)
        {
            var (claimed, finished) = await DispatchBatchAsync(cancellationToken);
            done += finished;
            if (claimed < _batch)
            {
                return done;
            }
        }
    }

    private async Task<(int Claimed, int Finished)> DispatchBatchAsync(CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var pending = await db.Notifications
            .FromSql($"""
                SELECT * FROM notification
                WHERE push_sent_at IS NULL AND push_attempts < {MaxAttempts}
                ORDER BY created_at
                LIMIT {_batch}
                FOR UPDATE SKIP LOCKED
                """)
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        if (pending.Count == 0)
        {
            return (0, 0);
        }

        var users = pending.Select(n => n.UserId).Distinct().ToList();
        var devices = await db.PushDevices.AsNoTracking()
            .Where(d => users.Contains(d.UserId) && d.IsActive)
            .Select(d => new { d.Id, d.UserId, d.ExpoToken })
            .ToListAsync(cancellationToken);
        var preferences = await db.UserPreferences.AsNoTracking()
            .Where(p => users.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, cancellationToken);

        // One message per (notification, active device) when the runner wants that kind of alert
        var messages = new List<(Notification Notification, Guid DeviceId, PushMessage Message)>();
        foreach (var notification in pending)
        {
            if (preferences.TryGetValue(notification.UserId, out var preference) && !WantsPush(preference, notification.Type))
            {
                continue;
            }

            var data = JsonSerializer.Deserialize<Dictionary<string, string>>(notification.Data) ?? [];
            data["notificationId"] = notification.Id.ToString();
            messages.AddRange(devices.Where(d => d.UserId == notification.UserId)
                .Select(d => (notification, d.Id, new PushMessage(d.ExpoToken, notification.Title, notification.Body, data))));
        }

        var now = clock.GetUtcNow();
        IReadOnlyList<Push.PushTicket> tickets;
        try
        {
            tickets = messages.Count == 0 ? [] : await sender.SendAsync([.. messages.Select(m => m.Message)], cancellationToken);
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or JsonException && !cancellationToken.IsCancellationRequested)
        {
            // Expo did not answer: every notification of the batch counts an attempt and waits for the next run
            logger.LogWarning(exception, "Expo push failed for a batch of {Count} notifications", pending.Count);
            var ids = pending.Select(n => n.Id).ToList();
            await db.Notifications.Where(n => ids.Contains(n.Id))
                .ExecuteUpdateAsync(set => set.SetProperty(n => n.PushAttempts, n => (short)(n.PushAttempts + 1)), cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return (pending.Count, 0);
        }

        var unregistered = messages.Where((_, i) => tickets[i].Status == PushTicketStatus.DeviceNotRegistered).Select(m => m.DeviceId).Distinct().ToList();
        var used = messages.Where((_, i) => tickets[i].Status == PushTicketStatus.Ok).Select(m => m.DeviceId).Distinct().ToList();
        await db.PushDevices.Where(d => unregistered.Contains(d.Id)).ExecuteUpdateAsync(set => set.SetProperty(d => d.IsActive, false), cancellationToken);
        await db.PushDevices.Where(d => used.Contains(d.Id)).ExecuteUpdateAsync(set => set.SetProperty(d => d.LastUsedAt, now), cancellationToken);

        // Their receipts are checked later (CheckReceiptsAsync): that is where Expo reports most dead tokens
        db.PushTickets.AddRange(messages
            .Select((m, i) => (m.DeviceId, Ticket: tickets[i]))
            .Where(t => t.Ticket.Status == PushTicketStatus.Ok && t.Ticket.Id is not null)
            .Select(t => new Domain.Notifications.PushTicket { Id = t.Ticket.Id!, DeviceId = t.DeviceId, CreatedAt = now }));
        await db.SaveChangesAsync(cancellationToken);

        var retry = messages
            .Select((m, i) => (m.Notification.Id, tickets[i].Status))
            .GroupBy(t => t.Id)
            .Where(g => g.All(t => t.Status != PushTicketStatus.Ok) && g.Any(t => t.Status == PushTicketStatus.Failed))
            .Select(g => g.Key)
            .ToList();
        var finished = pending.Select(n => n.Id).Except(retry).ToList();
        await db.Notifications.Where(n => finished.Contains(n.Id)).ExecuteUpdateAsync(
            set => set.SetProperty(n => n.PushSentAt, now).SetProperty(n => n.PushAttempts, n => (short)(n.PushAttempts + 1)), cancellationToken);
        await db.Notifications.Where(n => retry.Contains(n.Id))
            .ExecuteUpdateAsync(set => set.SetProperty(n => n.PushAttempts, n => (short)(n.PushAttempts + 1)), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return (pending.Count, finished.Count);
    }

    // D-45: Expo keeps receipts for about a day and has them ready after a few minutes. Every hourly run asks for the
    // receipts of the tickets older than ReceiptDelay, deactivates the devices reported as DeviceNotRegistered and forgets
    // the tickets it got an answer for, or that are too old to have one
    public static readonly TimeSpan ReceiptDelay = TimeSpan.FromMinutes(15);
    public static readonly TimeSpan ReceiptLifetime = TimeSpan.FromHours(24);

    public async Task<int> CheckReceiptsAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var readyBefore = now - ReceiptDelay;
        var tickets = await db.PushTickets.AsNoTracking()
            .Where(t => t.CreatedAt <= readyBefore)
            .OrderBy(t => t.CreatedAt)
            .Take(ExpoPushSender.MaxReceiptsPerRequest)
            .Select(t => new { t.Id, t.DeviceId, t.CreatedAt })
            .ToListAsync(cancellationToken);
        if (tickets.Count == 0)
        {
            return 0;
        }

        var receipts = await sender.GetReceiptsAsync([.. tickets.Select(t => t.Id)], cancellationToken);
        var dead = tickets.Where(t => receipts.GetValueOrDefault(t.Id) == PushTicketStatus.DeviceNotRegistered).Select(t => t.DeviceId).Distinct().ToList();
        await db.PushDevices.Where(d => dead.Contains(d.Id)).ExecuteUpdateAsync(set => set.SetProperty(d => d.IsActive, false), cancellationToken);

        var expiredBefore = now - ReceiptLifetime;
        var forget = tickets.Where(t => receipts.ContainsKey(t.Id) || t.CreatedAt <= expiredBefore).Select(t => t.Id).ToList();
        await db.PushTickets.Where(t => forget.Contains(t.Id)).ExecuteDeleteAsync(cancellationToken);
        return dead.Count;
    }

    // LLD §2.3 user_preference.notify_*: the switches of P-30 (CTZ-78). They silence the push, not the inbox (D-45)
    private static bool WantsPush(Domain.Profiles.UserPreference preference, NotificationType type) => type switch
    {
        NotificationType.ZoneStolen => preference.NotifyZoneStolen,
        NotificationType.Kudos => preference.NotifyKudos,
        NotificationType.Comment => preference.NotifyComments,
        NotificationType.NewFollower or NotificationType.FollowRequest => preference.NotifyFollowers,
        NotificationType.ChallengeCompleted or NotificationType.ChallengeNew => preference.NotifyChallenges,
        _ => true,
    };
}
