using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Modules.Platform;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Api.Modules.Progression.Services;
using Terrun.Domain.Activities;
using Terrun.Domain.Progression;
using Terrun.Domain.Territory;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Territory.Services;

// LLD §4.2 and §4.5 (CTZ-40, D-40): writes what a route conquers and takes it back when the activity is deleted. Always
// inside the caller's transaction. The territory changes of one runner go one at a time (advisory lock on the runner),
// so a deletion that recalculates a mask never misses the visits of an activity being processed at the same moment
public sealed class TerritoryLedger(
    TerrunDbContext db,
    SystemSettingsReader settings,
    TimeProvider clock,
    XpLedger xp,
    ProgressionSettings progression,
    NotificationWriter notifications,
    NeighborhoodRulerLedger rulers)
{
    private const int _wgs84Srid = 4326;

    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(_wgs84Srid);

    private static readonly string[] _ownershipKeys =
    [
        SystemSettingsReader.TerritoryOwnershipWindowDays,
        SystemSettingsReader.TerritoryMinOwnershipPoints,
    ];

    // Returns the zones conquered for the first time by this activity (P-09 shows them; CTZ-51 gives their XP)
    public async Task<IReadOnlyList<long>> ApplyAsync(Activity activity, IReadOnlyList<SubCell> cells, int conquestThreshold, CancellationToken cancellationToken)
    {
        if (cells.Count == 0)
        {
            return [];
        }

        await LockRunnerAsync(activity.UserId, cancellationToken);
        var userId = activity.UserId;
        var activityId = activity.Id;
        var visitDate = GameCalendar.DayOf(activity.StartedAt);
        var startedAt = activity.StartedAt;
        var endedAt = activity.EndedAt;

        var zones = cells.Select(c => c.ZoneH3).Distinct().ToArray();
        await EnsureZonesAsync(zones, cancellationToken);

        var cellZones = cells.Select(c => c.ZoneH3).ToArray();
        var cellIds = cells.Select(c => c.CellH3).ToArray();
        var positions = cells.Select(c => (short)c.Position).ToArray();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO cell_visit (user_id, activity_id, zone_h3, cell_h3, position, visit_date)
            SELECT {userId}, {activityId}, t.zone_h3, t.cell_h3, t.position, {visitDate}
            FROM unnest({cellZones}, {cellIds}, {positions}) AS t(zone_h3, cell_h3, position)
            ON CONFLICT (activity_id, cell_h3) DO NOTHING
            """,
            cancellationToken);

        // The mask only grows: OR with what the runner already had in each zone
        var masks = zones.Select(z => (short)ZoneMask.Of(cells.Where(c => c.ZoneH3 == z).Select(c => c.Position))).ToArray();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO zone_progress (user_id, zone_h3, cell_mask, first_visit_at, last_visit_at)
            SELECT {userId}, t.zone_h3, t.cell_mask, {startedAt}, {endedAt}
            FROM unnest({zones}, {masks}) AS t(zone_h3, cell_mask)
            ON CONFLICT (user_id, zone_h3) DO UPDATE SET
                cell_mask = zone_progress.cell_mask | excluded.cell_mask,
                first_visit_at = LEAST(zone_progress.first_visit_at, excluded.first_visit_at),
                last_visit_at = GREATEST(zone_progress.last_visit_at, excluded.last_visit_at)
            """,
            cancellationToken);

        var conquered = await ConquerAsync(userId, activityId, endedAt, zones, conquestThreshold, cancellationToken);

        // LLD §4.3 (CTZ-50): the new visits may change who dominates each touched zone
        await RecalculateOwnershipAsync(zones, activity, cancellationToken);
        return conquered;
    }

    private async Task<IReadOnlyList<long>> ConquerAsync(
        Guid userId, Guid activityId, DateTimeOffset endedAt, long[] zones, int conquestThreshold, CancellationToken cancellationToken)
    {
        var reached = await db.ZoneProgress.AsNoTracking()
            .Where(p => p.UserId == userId && zones.Contains(p.ZoneH3) && p.VisitedCells >= conquestThreshold)
            .Select(p => p.ZoneH3)
            .ToArrayAsync(cancellationToken);
        if (reached.Length == 0)
        {
            return [];
        }

        // Conquest is permanent and happens once per runner and zone (MT-08): the unique index skips the ones they had
        var conquered = await db.Database.SqlQuery<long>(
            $"""
            INSERT INTO conquest (user_id, zone_h3, activity_id, conquered_at)
            SELECT {userId}, zone_h3, {activityId}, {endedAt} FROM unnest({reached}) AS t(zone_h3)
            ON CONFLICT (user_id, zone_h3) DO NOTHING
            RETURNING zone_h3 AS "Value"
            """)
            .ToListAsync(cancellationToken);
        await AddConquerorsAsync(userId, [.. conquered], +1, cancellationToken);

        // LLD §4.2 and §4.4 (CTZ-51): +xp.conquest for each new conquest, once (reference conquest:<id>)
        if (conquered.Count > 0)
        {
            var rules = await progression.XpRulesAsync(cancellationToken);
            var ids = await db.Conquests.AsNoTracking()
                .Where(c => c.UserId == userId && conquered.Contains(c.ZoneH3))
                .Select(c => c.Id)
                .ToListAsync(cancellationToken);
            foreach (var id in ids)
            {
                await xp.GrantAsync(userId, XpReason.Conquest, rules.Conquest, XpLedger.ConquestPrefix + id, activityId, cancellationToken);
            }
        }

        return conquered;
    }

    // LLD §4.5: called before the activity row is deleted (its visits go with it, on cascade). Rebuilds the masks of the
    // zones it touched from the remaining visits and takes back the conquests that fall below the threshold (MT-13)
    // Returns the conquests it took back, so their XP is reverted too (CTZ-51)
    public async Task<IReadOnlyList<Guid>> RevertAsync(Guid userId, Guid activityId, int conquestThreshold, CancellationToken cancellationToken)
    {
        await LockRunnerAsync(userId, cancellationToken);
        var zones = await db.CellVisits.AsNoTracking()
            .Where(v => v.ActivityId == activityId)
            .Select(v => v.ZoneH3)
            .Distinct()
            .ToArrayAsync(cancellationToken);
        if (zones.Length == 0)
        {
            return [];
        }

        await db.CellVisits.Where(v => v.ActivityId == activityId).ExecuteDeleteAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""
            UPDATE zone_progress p SET
                cell_mask = r.cell_mask, first_visit_at = r.first_visit_at, last_visit_at = r.last_visit_at
            FROM (
                SELECT v.zone_h3, bit_or(1 << v.position)::smallint AS cell_mask,
                       min(a.started_at) AS first_visit_at, max(a.ended_at) AS last_visit_at
                FROM cell_visit v JOIN activity a ON a.id = v.activity_id
                WHERE v.user_id = {userId} AND v.zone_h3 = ANY({zones})
                GROUP BY v.zone_h3
            ) r
            WHERE p.user_id = {userId} AND p.zone_h3 = r.zone_h3
            """,
            cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""
            DELETE FROM zone_progress p
            WHERE p.user_id = {userId} AND p.zone_h3 = ANY({zones})
              AND NOT EXISTS (SELECT 1 FROM cell_visit v WHERE v.user_id = p.user_id AND v.zone_h3 = p.zone_h3)
            """,
            cancellationToken);

        var lost = await db.Conquests.AsNoTracking()
            .Where(c => c.UserId == userId && zones.Contains(c.ZoneH3)
                && !db.ZoneProgress.Any(p => p.UserId == c.UserId && p.ZoneH3 == c.ZoneH3 && p.VisitedCells >= conquestThreshold))
            .Select(c => new { c.Id, c.ZoneH3 })
            .ToListAsync(cancellationToken);
        var lostIds = lost.Select(c => c.Id).ToList();
        await db.Conquests.Where(c => lostIds.Contains(c.Id)).ExecuteDeleteAsync(cancellationToken);
        await AddConquerorsAsync(userId, [.. lost.Select(c => c.ZoneH3)], -1, cancellationToken);
        await RecalculateOwnershipAsync(zones, activity: null, cancellationToken);
        return lostIds;
    }

    // LLD §4.5 (#219, D-73): a deleted account leaves the map. Its visits, progress and conquests go; the zones it owned
    // are freed without an event (nobody stole them) and recalculated, so the runner with the most points gains them, and
    // the crowns of their neighborhoods move with them. The caller then removes the account's own zone events
    public async Task RemoveRunnerAsync(Guid userId, CancellationToken cancellationToken)
    {
        await LockRunnerAsync(userId, cancellationToken);
        var visited = await db.CellVisits.AsNoTracking()
            .Where(v => v.UserId == userId)
            .Select(v => v.ZoneH3)
            .Distinct()
            .ToListAsync(cancellationToken);
        var conquered = await db.Conquests.AsNoTracking()
            .Where(c => c.UserId == userId)
            .Select(c => c.ZoneH3)
            .ToArrayAsync(cancellationToken);

        // Same order as RecalculateOwnershipAsync (ascending), so a route being processed at the same time never deadlocks
        var owned = await db.ZoneOwnerships
            .FromSql($"SELECT * FROM zone_ownership WHERE owner_id = {userId} ORDER BY zone_h3 FOR UPDATE")
            .AsNoTracking()
            .Select(o => o.ZoneH3)
            .ToListAsync(cancellationToken);
        var now = clock.GetUtcNow();
        await db.ZoneOwnerships.Where(o => o.OwnerId == userId).ExecuteUpdateAsync(
            set => set
                .SetProperty(o => o.OwnerId, (Guid?)null)
                .SetProperty(o => o.OwnerPoints, 0)
                .SetProperty(o => o.OwnedSince, (DateTimeOffset?)null)
                .SetProperty(o => o.RecalculatedAt, now)
                .SetProperty(o => o.Version, o => o.Version + 1),
            cancellationToken);

        await AddConquerorsAsync(userId, conquered, -1, cancellationToken);
        await db.Conquests.Where(c => c.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.ZoneProgress.Where(p => p.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.CellVisits.Where(v => v.UserId == userId).ExecuteDeleteAsync(cancellationToken);

        var zones = visited.Union(owned).ToList();
        await RecalculateOwnershipAsync(zones, activity: null, cancellationToken);

        // A crown the account held moves even when none of its zones found a new owner
        await rulers.RecalculateForZonesAsync(zones, activityUserId: null, activityId: null, cancellationToken);
    }

    // LLD §4.3 (CTZ-50, D-43): the nightly job recalculates every zone that has an owner, so points that leave the window
    // are lost even if the job missed a night. Zones without an owner cannot gain one when points only expire
    public async Task<int> RecalculateOwnedZonesAsync(CancellationToken cancellationToken)
    {
        var zones = await db.ZoneOwnerships.AsNoTracking()
            .Where(o => o.OwnerId != null)
            .OrderBy(o => o.ZoneH3)
            .Select(o => o.ZoneH3)
            .ToListAsync(cancellationToken);
        foreach (var zone in zones)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await RecalculateOwnershipAsync([zone], activity: null, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        return zones.Count;
    }

    // LLD §4.3. Zones are locked in ascending order, so two activities that touch the same zones never deadlock; the lock
    // on the zone_ownership row makes the second one count the visits of the first after it commits (no lost update)
    private async Task RecalculateOwnershipAsync(IEnumerable<long> zones, Activity? activity, CancellationToken cancellationToken)
    {
        var values = await settings.GetNumbersAsync(_ownershipKeys, cancellationToken);
        var windowDays = (int)values[SystemSettingsReader.TerritoryOwnershipWindowDays];
        var minPoints = (int)values[SystemSettingsReader.TerritoryMinOwnershipPoints];
        var now = clock.GetUtcNow();
        var windowStart = GameCalendar.DayOf(now).AddDays(-windowDays);
        var changed = new List<long>();

        foreach (var zone in zones.Distinct().Order())
        {
            await db.Database.ExecuteSqlAsync(
                $"INSERT INTO zone_ownership (zone_h3, owner_points, recalculated_at, version) VALUES ({zone}, 0, {now}, 0) ON CONFLICT (zone_h3) DO NOTHING",
                cancellationToken);
            var current = await db.ZoneOwnerships
                .FromSql($"SELECT * FROM zone_ownership WHERE zone_h3 = {zone} FOR UPDATE")
                .AsNoTracking()
                .SingleAsync(cancellationToken);

            var standings = await db.CellVisits.AsNoTracking()
                .Where(v => v.ZoneH3 == zone && v.VisitDate >= windowStart)
                .GroupBy(v => v.UserId)
                .Select(g => new OwnershipStanding(g.Key, g.Count(), g.Max(v => v.Id)))
                .ToListAsync(cancellationToken);
            var verdict = OwnershipJudge.Judge(current.OwnerId, standings, minPoints);

            if (verdict.Change == OwnershipChange.None)
            {
                await db.ZoneOwnerships.Where(o => o.ZoneH3 == zone).ExecuteUpdateAsync(
                    set => set.SetProperty(o => o.OwnerPoints, verdict.OwnerPoints).SetProperty(o => o.RecalculatedAt, now),
                    cancellationToken);
                if (activity is not null && verdict.OwnerId == activity.UserId)
                {
                    await AddEventAsync(zone, ZoneEventType.Defended, activity.UserId, previousOwnerId: null, activity.Id, verdict.OwnerPoints, now, cancellationToken);
                }

                continue;
            }

            await db.ZoneOwnerships.Where(o => o.ZoneH3 == zone).ExecuteUpdateAsync(
                set => set
                    .SetProperty(o => o.OwnerId, verdict.OwnerId)
                    .SetProperty(o => o.OwnerPoints, verdict.OwnerPoints)
                    .SetProperty(o => o.OwnedSince, verdict.OwnerId == null ? null : now)
                    .SetProperty(o => o.RecalculatedAt, now)
                    .SetProperty(o => o.Version, o => o.Version + 1),
                cancellationToken);

            var type = verdict.Change switch
            {
                OwnershipChange.Gained => ZoneEventType.OwnershipGained,
                OwnershipChange.Stolen => ZoneEventType.Stolen,
                _ => ZoneEventType.LostInactivity,
            };
            var eventActivity = activity is not null && activity.UserId == verdict.OwnerId ? activity.Id : (Guid?)null;
            var eventId = await AddEventAsync(zone, type, verdict.OwnerId, current.OwnerId, eventActivity, verdict.OwnerPoints, now, cancellationToken);
            await PayOwnershipXpAsync(type, verdict.OwnerId, eventId, eventActivity, cancellationToken);

            // MT-10 (CTZ-62): the runner who lost the zone gets the alert (inbox and push)
            if (type == ZoneEventType.Stolen && current.OwnerId is { } previous && verdict.OwnerId is { } thief)
            {
                await notifications.ZoneStolenAsync(previous, thief, H3Grid.ToHex(zone), eventId, cancellationToken);
            }
            await MoveOwnedZoneAsync(current.OwnerId, verdict.OwnerId, isSteal: verdict.Change == OwnershipChange.Stolen, cancellationToken);
            changed.Add(zone);
        }

        // LLD §4.3 (CTZ-94): a zone that changed owner may move the crown of its neighborhood (MT-19, MT-20)
        await rulers.RecalculateForZonesAsync(changed, activity?.UserId, activity?.Id, cancellationToken);
    }

    private async Task<long> AddEventAsync(
        long zone, ZoneEventType type, Guid? userId, Guid? previousOwnerId, Guid? activityId, int points, DateTimeOffset at, CancellationToken cancellationToken)
    {
        var zoneEvent = new ZoneEvent
        {
            ZoneH3 = zone,
            Type = type,
            UserId = userId,
            PreviousOwnerId = previousOwnerId,
            ActivityId = activityId,
            Points = points,
            OccurredAt = at,
        };
        db.ZoneEvents.Add(zoneEvent);
        await db.SaveChangesAsync(cancellationToken);
        return zoneEvent.Id;
    }

    // LLD §4.3 and §4.4 (CTZ-51): +xp.ownership when the zone is gained, +xp.steal when it is stolen (MT-10); also when
    // the change comes from the nightly job or a deletion. Once per event
    private async Task PayOwnershipXpAsync(ZoneEventType type, Guid? ownerId, long eventId, Guid? activityId, CancellationToken cancellationToken)
    {
        if (ownerId is not { } owner || type is not (ZoneEventType.OwnershipGained or ZoneEventType.Stolen))
        {
            return;
        }

        var rules = await progression.XpRulesAsync(cancellationToken);
        var (reason, amount, prefix) = type == ZoneEventType.Stolen
            ? (XpReason.Steal, rules.Steal, XpLedger.StealPrefix)
            : (XpReason.Ownership, rules.Ownership, XpLedger.OwnershipPrefix);
        await xp.GrantAsync(owner, reason, amount, prefix + eventId, activityId, cancellationToken);
    }

    // user_stats.zones_owned of both runners and total_steals of the one who stole (P-15, rankings of CTZ-42)
    private async Task MoveOwnedZoneAsync(Guid? previousOwner, Guid? newOwner, bool isSteal, CancellationToken cancellationToken)
    {
        if (previousOwner is { } previous)
        {
            await db.UserStats.Where(s => s.UserId == previous)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.ZonesOwned, s => s.ZonesOwned - 1), cancellationToken);
        }

        if (newOwner is { } owner)
        {
            var steals = isSteal ? 1 : 0;
            await db.UserStats.Where(s => s.UserId == owner).ExecuteUpdateAsync(
                set => set
                    .SetProperty(s => s.ZonesOwned, s => s.ZonesOwned + 1)
                    .SetProperty(s => s.TotalSteals, s => s.TotalSteals + steals),
                cancellationToken);
        }
    }

    // A zone exists once someone touches it; two runners creating the same zone at once are fine (ON CONFLICT). CTZ-94: it
    // belongs to the neighborhood that contains its center, and takes its city and country
    private async Task EnsureZonesAsync(long[] zones, CancellationToken cancellationToken)
    {
        var existing = await db.Zones.AsNoTracking().Where(z => zones.Contains(z.H3)).Select(z => z.H3).ToListAsync(cancellationToken);
        foreach (var zone in zones.Except(existing))
        {
            var boundary = H3Grid.ZoneBoundary(zone);
            var ring = boundary.Append(boundary[0]).Select(p => new Coordinate(p.Lon, p.Lat)).ToArray();
            var polygon = _geometry.CreatePolygon(ring);
            var centerPoint = H3Grid.ZoneCenter(zone);
            var center = _geometry.CreatePoint(new Coordinate(centerPoint.Lon, centerPoint.Lat));
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO zone (h3, polygon, center, neighborhood_id, city, country)
                SELECT {zone}, {polygon}::geography, {center}::geography, n.id, n.city, n.country
                FROM (SELECT 1) AS one
                LEFT JOIN LATERAL (
                    SELECT id, city, country FROM neighborhood
                    WHERE ST_Covers(boundary, {center}::geography)
                    ORDER BY id
                    LIMIT 1
                ) AS n ON true
                ON CONFLICT (h3) DO NOTHING
                """,
                cancellationToken);
        }
    }

    private async Task AddConquerorsAsync(Guid userId, long[] zones, int delta, CancellationToken cancellationToken)
    {
        if (zones.Length == 0)
        {
            return;
        }

        var count = zones.Length * delta;
        await db.Zones.Where(z => zones.Contains(z.H3))
            .ExecuteUpdateAsync(set => set.SetProperty(z => z.TotalConquerors, z => z.TotalConquerors + delta), cancellationToken);
        await db.UserStats.Where(s => s.UserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.ZonesConquered, s => s.ZonesConquered + count), cancellationToken);
    }

    private Task LockRunnerAsync(Guid userId, CancellationToken cancellationToken) => RunnerLock.AcquireAsync(db, userId, cancellationToken);
}
