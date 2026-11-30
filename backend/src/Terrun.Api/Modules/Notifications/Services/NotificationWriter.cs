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
}
