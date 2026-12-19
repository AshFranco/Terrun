using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Domain.Notifications;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Notifications.Services;

// LLD §4.3 (CTZ-62, MT-10): writes the notifications inside the caller's transaction. The row is both the item of the
// inbox and the outbox of the push (PushDispatchJob)
public sealed class NotificationWriter(TerrunDbContext db)
{
    public async Task ZoneStolenAsync(Guid previousOwnerId, Guid thiefId, string zoneHex, long zoneEventId, CancellationToken cancellationToken)
    {
        var handle = await db.Profiles.AsNoTracking().Where(p => p.UserId == thiefId).Select(p => p.Handle).SingleAsync(cancellationToken);
        var data = JsonSerializer.Serialize(new Dictionary<string, string>
        {
            ["type"] = "zone_stolen",
            ["h3"] = zoneHex,
            ["zoneEventId"] = zoneEventId.ToString(System.Globalization.CultureInfo.InvariantCulture),
        });
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO notification (user_id, type, title, body, data)
            VALUES ({previousOwnerId}, {NotificationType.ZoneStolen}, {NotificationTexts.ZoneStolenTitle}, {NotificationTexts.ZoneStolenBody(handle)}, {data}::jsonb)
            """,
            cancellationToken);
    }

    // CTZ-70: a medal was unlocked (P-24); data opens the catalog of medals
    public Task AchievementAsync(Guid userId, string code, string name, int xp, CancellationToken cancellationToken) =>
        AddAsync(userId, NotificationType.Achievement, NotificationTexts.AchievementTitle, NotificationTexts.AchievementBody(name, xp),
            new() { ["type"] = "achievement", ["code"] = code }, cancellationToken);

    // CTZ-70: a challenge reached its goal (P-26)
    public Task ChallengeCompletedAsync(Guid userId, Guid challengeId, string title, int xp, CancellationToken cancellationToken) =>
        AddAsync(userId, NotificationType.ChallengeCompleted, NotificationTexts.ChallengeCompletedTitle, NotificationTexts.ChallengeCompletedBody(title, xp),
            new() { ["type"] = "challenge_completed", ["challengeId"] = challengeId.ToString() }, cancellationToken);

    // CTZ-70 (D-47): the next edition of a recurring challenge opened; it goes to the participants of the last one
    public async Task ChallengeNewAsync(IEnumerable<Guid> userIds, Guid challengeId, string title, CancellationToken cancellationToken)
    {
        foreach (var userId in userIds)
        {
            await AddAsync(userId, NotificationType.ChallengeNew, NotificationTexts.ChallengeNewTitle, NotificationTexts.ChallengeNewBody(title),
                new() { ["type"] = "challenge_new", ["challengeId"] = challengeId.ToString() }, cancellationToken);
        }
    }

    // CTZ-94 (RF-23): the runner now holds the crown of a neighborhood (P-34)
    public Task NeighborhoodRulerGainedAsync(Guid userId, Guid neighborhoodId, string name, int zonesOwned, CancellationToken cancellationToken) =>
        AddAsync(userId, NotificationType.NeighborhoodRulerGained, NotificationTexts.NeighborhoodRulerGainedTitle,
            NotificationTexts.NeighborhoodRulerGainedBody(name, zonesOwned),
            new() { ["type"] = "neighborhood_ruler_gained", ["neighborhoodId"] = neighborhoodId.ToString() }, cancellationToken);

    // CTZ-94: the runner lost the crown, to another runner or because they no longer dominate enough zones
    public async Task NeighborhoodRulerLostAsync(Guid userId, Guid? newRulerId, Guid neighborhoodId, string name, CancellationToken cancellationToken)
    {
        var handle = newRulerId is { } ruler
            ? await db.Profiles.AsNoTracking().Where(p => p.UserId == ruler).Select(p => p.Handle).SingleAsync(cancellationToken)
            : null;
        await AddAsync(userId, NotificationType.NeighborhoodRulerLost, NotificationTexts.NeighborhoodRulerLostTitle,
            NotificationTexts.NeighborhoodRulerLostBody(name, handle),
            new() { ["type"] = "neighborhood_ruler_lost", ["neighborhoodId"] = neighborhoodId.ToString() }, cancellationToken);
    }

    private Task AddAsync(Guid userId, NotificationType type, string title, string body, Dictionary<string, string> data, CancellationToken cancellationToken)
    {
        var json = JsonSerializer.Serialize(data);
        return db.Database.ExecuteSqlAsync(
            $"INSERT INTO notification (user_id, type, title, body, data) VALUES ({userId}, {type}, {title}, {body}, {json}::jsonb)",
            cancellationToken);
    }
}
