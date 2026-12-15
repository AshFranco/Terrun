using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

public sealed class XpQueryService(TerrunDbContext db, ProgressionSettings settings)
{
    public async Task<XpResponse> MineAsync(Guid userId, XpListQuery query, CancellationToken cancellationToken)
    {
        var stats = await db.UserStats.AsNoTracking().Where(s => s.UserId == userId)
            .Select(s => new { s.TotalXp, s.Level }).SingleAsync(cancellationToken);
        var curve = await settings.LevelCurveAsync(cancellationToken);

        var movements = db.XpTransactions.AsNoTracking().Where(t => t.UserId == userId);
        if (query.Cursor is { } cursor)
        {
            movements = movements.Where(t => t.Id < cursor);
        }

        var page = await movements
            .OrderByDescending(t => t.Id)
            .Take(query.Limit + 1)
            .Select(t => new { t.Id, t.Reason, t.Amount, t.ActivityId, t.CreatedAt })
            .ToListAsync(cancellationToken);
        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;

        return new XpResponse(
            stats.TotalXp,
            stats.Level,
            curve.XpForLevel(stats.Level),
            curve.XpForLevel(stats.Level + 1),
            [.. items.Select(t => new XpMovement(t.Reason, t.Amount, t.ActivityId, t.CreatedAt))],
            hasMore ? items[^1].Id.ToString(System.Globalization.CultureInfo.InvariantCulture) : null);
    }
}
