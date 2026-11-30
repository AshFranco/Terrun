using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Contracts;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Notifications.Services;

// LLD §3.2 (M10, P-06, CTZ-55/CTZ-64): the Expo push tokens of the runner's phones
public sealed class DeviceRegistry(TerrunDbContext db, TimeProvider clock)
{
    // A token is one phone: if another account had it (someone logged out and another logged in on the same phone), it
    // moves to the current runner and is active again
    public async Task RegisterAsync(Guid userId, RegisterDeviceRequest request, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var token = request.ExpoToken.Trim();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO push_device (user_id, expo_token, platform, is_active, last_used_at, created_at)
            VALUES ({userId}, {token}, {request.Platform}, true, {now}, {now})
            ON CONFLICT (expo_token) DO UPDATE SET
                user_id = excluded.user_id, platform = excluded.platform, is_active = true, last_used_at = excluded.last_used_at
            """,
            cancellationToken);
    }

    // On logout (LLD §3.2): idempotent, and only the runner's own token is removed
    public Task UnregisterAsync(Guid userId, string expoToken, CancellationToken cancellationToken) =>
        db.PushDevices.Where(d => d.UserId == userId && d.ExpoToken == expoToken).ExecuteDeleteAsync(cancellationToken);
}
