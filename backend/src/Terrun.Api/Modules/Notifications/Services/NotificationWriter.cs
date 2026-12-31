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

    // #221: someone follows the runner, or asks to if the profile is private (P-16, P-18)
    public async Task FollowAsync(Guid userId, Guid followerId, bool isRequest, CancellationToken cancellationToken)
    {
        var handle = await HandleAsync(followerId, cancellationToken);
        await AddOnceADayAsync(
            userId,
            isRequest ? NotificationType.FollowRequest : NotificationType.NewFollower,
            isRequest ? NotificationTexts.FollowRequestTitle : NotificationTexts.NewFollowerTitle,
            isRequest ? NotificationTexts.FollowRequestBody(handle) : NotificationTexts.NewFollowerBody(handle),
            new() { ["type"] = isRequest ? "follow_request" : "new_follower", ["userId"] = followerId.ToString() },
            cancellationToken);
    }

    // #221 (P-11)
    public async Task KudosAsync(Guid ownerId, Guid userId, Guid activityId, CancellationToken cancellationToken) =>
        await AddOnceADayAsync(
            ownerId, NotificationType.Kudos, NotificationTexts.KudosTitle, NotificationTexts.KudosBody(await HandleAsync(userId, cancellationToken)),
            new() { ["type"] = "kudos", ["activityId"] = activityId.ToString(), ["userId"] = userId.ToString() }, cancellationToken);

    // #221 (P-11)
    public async Task CommentAsync(Guid ownerId, Guid userId, Guid activityId, Guid commentId, string body, CancellationToken cancellationToken) =>
        await AddAsync(
            ownerId, NotificationType.Comment, NotificationTexts.CommentTitle, NotificationTexts.CommentBody(await HandleAsync(userId, cancellationToken), body),
            new() { ["type"] = "comment", ["activityId"] = activityId.ToString(), ["commentId"] = commentId.ToString(), ["userId"] = userId.ToString() }, cancellationToken);

    private Task<string> HandleAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Profiles.AsNoTracking().Where(p => p.UserId == userId).Select(p => p.Handle).SingleAsync(cancellationToken);

    // Taking a kudos or a follow back and giving it again must not flood the other phone
    private Task AddOnceADayAsync(Guid userId, NotificationType type, string title, string body, Dictionary<string, string> data, CancellationToken cancellationToken)
    {
        var json = JsonSerializer.Serialize(data);
        return db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO notification (user_id, type, title, body, data)
            SELECT {userId}, {type}, {title}, {body}, {json}::jsonb
            WHERE NOT EXISTS (
                SELECT 1 FROM notification
                WHERE user_id = {userId} AND type = {type} AND data = {json}::jsonb AND created_at > now() - interval '1 day')
            """,
            cancellationToken);
    }

    private Task AddAsync(Guid userId, NotificationType type, string title, string body, Dictionary<string, string> data, CancellationToken cancellationToken)
    {
        var json = JsonSerializer.Serialize(data);
        return db.Database.ExecuteSqlAsync(
            $"INSERT INTO notification (user_id, type, title, body, data) VALUES ({userId}, {type}, {title}, {body}, {json}::jsonb)",
            cancellationToken);
    }
}
