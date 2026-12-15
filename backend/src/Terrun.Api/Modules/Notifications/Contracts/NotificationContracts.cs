using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Notifications;

namespace Terrun.Api.Modules.Notifications.Contracts;

// LLD §3.3 (M10, CTZ-62, D-45)
public sealed record RegisterDeviceRequest(string ExpoToken, DevicePlatform Platform);

// data = internal link for the app, e.g. { "type": "zone_stolen", "h3": "895f5e716bbffff" } opens P-13 (CTZ-64)
public sealed record NotificationResponse(
    Guid Id,
    NotificationType Type,
    string Title,
    string Body,
    IReadOnlyDictionary<string, string> Data,
    DateTimeOffset? ReadAt,
    DateTimeOffset CreatedAt);

public sealed record NotificationPage(IReadOnlyList<NotificationResponse> Items, string? NextCursor);

public sealed record UnreadCountResponse(int Count);

public sealed class NotificationListQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;

    [FromQuery(Name = "cursor")]
    public string? Cursor { get; set; }
}
