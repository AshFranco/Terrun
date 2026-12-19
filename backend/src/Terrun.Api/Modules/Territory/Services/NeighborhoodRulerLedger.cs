using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Domain.Territory;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Territory.Services;

// LLD §4.3 (CTZ-94, RF-23, D-72): the king or queen of a neighborhood is the runner who dominates most of its zones, with
// at least territory.min_zones_for_ruler. The same judge as the dominion of a zone decides it: a tie keeps the current
// ruler (MT-20) and, with no ruler among the tied, the one who reached that number of zones first wins; below the
// minimum nobody holds the crown (MT-19). Always inside the caller's transaction
public sealed class NeighborhoodRulerLedger(
    TerrunDbContext db,
    SystemSettingsReader settings,
    TimeProvider clock,
    NotificationWriter notifications)
{
    // The zones whose owner changed, already locked by the caller; the crown of their neighborhoods is recalculated after
    // them (zones first, then neighborhoods, both in ascending order, so two transactions never wait for each other)
    public async Task RecalculateForZonesAsync(IReadOnlyCollection<long> changedZones, Guid? activityUserId, Guid? activityId, CancellationToken cancellationToken)
    {
        if (changedZones.Count == 0)
        {
            return;
        }

        var triggers = await db.Zones.AsNoTracking()
            .Where(z => changedZones.Contains(z.H3) && z.NeighborhoodId != null)
            .Select(z => new { NeighborhoodId = z.NeighborhoodId!.Value, z.H3 })
            .ToListAsync(cancellationToken);
        foreach (var neighborhood in triggers.GroupBy(t => t.NeighborhoodId).OrderBy(g => g.Key))
        {
            await RecalculateAsync(neighborhood.Key, neighborhood.Min(t => t.H3), activityUserId, activityId, cancellationToken);
        }
    }

    // #217: the neighborhoods whose zones an import moved, inside the caller's transaction. No zone moved the crown, so its
    // event has no zone_h3, as with the nightly job
    public async Task RecalculateNeighborhoodsAsync(IEnumerable<Guid> neighborhoods, CancellationToken cancellationToken)
    {
        foreach (var neighborhood in neighborhoods.Distinct().Order())
        {
            await RecalculateAsync(neighborhood, triggerZone: null, activityUserId: null, activityId: null, cancellationToken);
        }
    }

    // The nightly job (after the zones): a safety net for a crown that no zone change moved, such as the first one after
    // the neighborhoods were loaded. One transaction per neighborhood
    public async Task<int> RecalculateAllAsync(CancellationToken cancellationToken)
    {
        var neighborhoods = await db.Neighborhoods.AsNoTracking().OrderBy(n => n.Id).Select(n => n.Id).ToListAsync(cancellationToken);
        foreach (var neighborhood in neighborhoods)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await RecalculateAsync(neighborhood, triggerZone: null, activityUserId: null, activityId: null, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        return neighborhoods.Count;
    }

    private async Task RecalculateAsync(Guid neighborhoodId, long? triggerZone, Guid? activityUserId, Guid? activityId, CancellationToken cancellationToken)
    {
        var minZones = await settings.GetAsync<int>(SystemSettingsReader.TerritoryMinZonesForRuler, cancellationToken);
        var now = clock.GetUtcNow();

        await db.Database.ExecuteSqlAsync(
            $"INSERT INTO neighborhood_ruler (neighborhood_id, zones_owned, recalculated_at, version) VALUES ({neighborhoodId}, 0, {now}, 0) ON CONFLICT (neighborhood_id) DO NOTHING",
            cancellationToken);
        var current = await db.NeighborhoodRulers
            .FromSql($"SELECT * FROM neighborhood_ruler WHERE neighborhood_id = {neighborhoodId} FOR UPDATE")
            .AsNoTracking()
            .SingleAsync(cancellationToken);

        var standings = await NeighborhoodStandings.QueryAsync(db, neighborhoodId, cancellationToken);
        var verdict = OwnershipJudge.Judge(
            current.RulerId,
            [.. standings.Select(s => new OwnershipStanding(s.UserId, s.ZonesOwned, s.ReachedOrder))],
            minZones);

        if (verdict.Change == OwnershipChange.None)
        {
            await db.NeighborhoodRulers.Where(r => r.NeighborhoodId == neighborhoodId).ExecuteUpdateAsync(
                set => set.SetProperty(r => r.ZonesOwned, verdict.OwnerPoints).SetProperty(r => r.RecalculatedAt, now),
                cancellationToken);
            return;
        }

        await db.NeighborhoodRulers.Where(r => r.NeighborhoodId == neighborhoodId).ExecuteUpdateAsync(
            set => set
                .SetProperty(r => r.RulerId, verdict.OwnerId)
                .SetProperty(r => r.ZonesOwned, verdict.OwnerPoints)
                .SetProperty(r => r.RulerSince, verdict.OwnerId == null ? null : now)
                .SetProperty(r => r.RecalculatedAt, now)
                .SetProperty(r => r.Version, r => r.Version + 1),
            cancellationToken);

        var zoneEvent = new ZoneEvent
        {
            ZoneH3 = triggerZone,
            NeighborhoodId = neighborhoodId,
            Type = verdict.OwnerId is null ? ZoneEventType.RulerLost : ZoneEventType.RulerGained,
            UserId = verdict.OwnerId,
            PreviousOwnerId = current.RulerId,
            ActivityId = activityUserId is not null && activityUserId == verdict.OwnerId ? activityId : null,
            Points = verdict.OwnerPoints,
            OccurredAt = now,
        };
        db.ZoneEvents.Add(zoneEvent);
        await db.SaveChangesAsync(cancellationToken);

        var name = await db.Neighborhoods.AsNoTracking().Where(n => n.Id == neighborhoodId).Select(n => n.Name).SingleAsync(cancellationToken);
        if (verdict.OwnerId is { } ruler)
        {
            await notifications.NeighborhoodRulerGainedAsync(ruler, neighborhoodId, name, verdict.OwnerPoints, cancellationToken);
        }

        if (current.RulerId is { } previous)
        {
            await notifications.NeighborhoodRulerLostAsync(previous, verdict.OwnerId, neighborhoodId, name, cancellationToken);
        }
    }
}

// The runners who dominate zones of a neighborhood. ReachedOrder = when they got the newest of the zones they hold now, so
// among runners with the same number of zones the one who reached it first goes first (same rule as a zone, LLD §4.3)
internal sealed record NeighborhoodStanding(Guid UserId, int ZonesOwned, long ReachedOrder);

internal static class NeighborhoodStandings
{
    public static async Task<IReadOnlyList<NeighborhoodStanding>> QueryAsync(TerrunDbContext db, Guid neighborhoodId, CancellationToken cancellationToken)
    {
        var rows = await (
            from ownership in db.ZoneOwnerships.AsNoTracking()
            join zone in db.Zones.AsNoTracking() on ownership.ZoneH3 equals zone.H3
            where zone.NeighborhoodId == neighborhoodId && ownership.OwnerId != null
            group ownership by ownership.OwnerId into owner
            select new { UserId = owner.Key!.Value, ZonesOwned = owner.Count(), Newest = owner.Max(o => o.OwnedSince) })
            .ToListAsync(cancellationToken);
        // Ordered by runner so an exact tie (two runners who got their zones in the same instant) always ends the same way
        return [.. rows.OrderBy(r => r.UserId).Select(r => new NeighborhoodStanding(r.UserId, r.ZonesOwned, (r.Newest ?? DateTimeOffset.MinValue).UtcTicks))];
    }
}
