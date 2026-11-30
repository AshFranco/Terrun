using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Progression;

namespace Terrun.Api.Modules.Progression.Contracts;

// LLD §3.3 (CTZ-51, D-44; P-24, CTZ-57): the level, the progress to the next one and the XP movements, newest first
public sealed record XpMovement(XpReason Reason, int Amount, Guid? ActivityId, DateTimeOffset CreatedAt);

public sealed record XpResponse(
    int TotalXp,
    int Level,
    int CurrentLevelXp,
    int NextLevelXp,
    IReadOnlyList<XpMovement> Items,
    string? NextCursor);

public sealed class XpListQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;

    // The id of the last movement of the previous page
    [FromQuery(Name = "cursor")]
    public long? Cursor { get; set; }
}
