using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Platform;
using Terrun.Domain.Activities;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Territory.Services;

// LLD §4.2 and §4.5 (CTZ-40, D-40): writes what a route conquers and takes it back when the activity is deleted. Always
// inside the caller's transaction. The territory changes of one runner go one at a time (advisory lock on the runner),
// so a deletion that recalculates a mask never misses the visits of an activity being processed at the same moment
public sealed class TerritoryLedger(TerrunDbContext db)
{
    private const int _wgs84Srid = 4326;

    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(_wgs84Srid);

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
        var visitDate = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(activity.StartedAt, GameCalendar.TimeZone).DateTime);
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
        return conquered;
    }

    // LLD §4.5: called before the activity row is deleted (its visits go with it, on cascade). Rebuilds the masks of the
    // zones it touched from the remaining visits and takes back the conquests that fall below the threshold (MT-13)
    public async Task RevertAsync(Guid userId, Guid activityId, int conquestThreshold, CancellationToken cancellationToken)
    {
        await LockRunnerAsync(userId, cancellationToken);
        var zones = await db.CellVisits.AsNoTracking()
            .Where(v => v.ActivityId == activityId)
            .Select(v => v.ZoneH3)
            .Distinct()
            .ToArrayAsync(cancellationToken);
        if (zones.Length == 0)
        {
            return;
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

        var lost = await db.Database.SqlQuery<long>(
            $"""
            DELETE FROM conquest c
            WHERE c.user_id = {userId} AND c.zone_h3 = ANY({zones})
              AND NOT EXISTS (
                  SELECT 1 FROM zone_progress p
                  WHERE p.user_id = c.user_id AND p.zone_h3 = c.zone_h3 AND p.visited_cells >= {conquestThreshold})
            RETURNING c.zone_h3 AS "Value"
            """)
            .ToListAsync(cancellationToken);
        await AddConquerorsAsync(userId, [.. lost], -1, cancellationToken);
    }

    // A zone exists once someone touches it; two runners creating the same zone at once are fine (ON CONFLICT)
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
                $"INSERT INTO zone (h3, polygon, center) VALUES ({zone}, {polygon}::geography, {center}::geography) ON CONFLICT (h3) DO NOTHING",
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

    private Task LockRunnerAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({"territory:" + userId}, 0))", cancellationToken);
}
