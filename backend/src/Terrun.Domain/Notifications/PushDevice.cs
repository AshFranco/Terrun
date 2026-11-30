namespace Terrun.Domain.Notifications;

// LLD §2.3 (M10, CTZ-62): an Expo push token of a phone. A token that Expo reports as no longer registered is deactivated
public sealed class PushDevice
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public required string ExpoToken { get; set; }

    public DevicePlatform Platform { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTimeOffset? LastUsedAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
