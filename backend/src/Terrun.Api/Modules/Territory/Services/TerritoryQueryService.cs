using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Platform;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Domain.Errors;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Territory.Services;

// LLD §3.3 (CTZ-41, RF-19, RF-21, D-41): what the map and the zone sheet show to the runner. Ownership (owner, points,
// expiry, owned/at risk) is filled by CTZ-50; until then it is null or 0
public sealed class TerritoryQueryService(TerrunDbContext db, SystemSettingsReader settings, TimeProvider clock)
{
    private const int _wgs84Srid = 4326;
    private const int _topSize = 5;

    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(_wgs84Srid);

    private static readonly string[] _mapKeys =
    [
        SystemSettingsReader.TerritoryZoneResolution,
        SystemSettingsReader.TerritoryConquestThreshold,
        SystemSettingsReader.MapMaxZonesPerBbox,
    ];

    private static readonly string[] _detailKeys =
    [
        SystemSettingsReader.TerritoryZoneResolution,
        SystemSettingsReader.TerritoryConquestThreshold,
        SystemSettingsReader.TerritoryOwnershipWindowDays,
    ];

    // RNF-05: up to map.max_zones_per_bbox zones in less than a second. The limit is checked on the area of the box (not
    // on the data), so the app always knows when to ask the runner to zoom in
    public async Task<ZoneFeatureCollection> MapAsync(Guid userId, BoundingBox box, CancellationToken cancellationToken)
    {
        var values = await settings.GetNumbersAsync(_mapKeys, cancellationToken);
        var resolution = (int)values[SystemSettingsReader.TerritoryZoneResolution];
        var maxZones = values[SystemSettingsReader.MapMaxZonesPerBbox];
        if (H3Grid.EstimateZonesInBox(box.MinLon, box.MinLat, box.MaxLon, box.MaxLat, resolution) > maxZones)
        {
            throw new BusinessRuleException(ErrorCodes.BboxTooLarge, $"The map area holds more than {maxZones} zones; zoom in.");
        }

        var envelope = _geometry.ToGeometry(new Envelope(box.MinLon, box.MaxLon, box.MinLat, box.MaxLat));
        var zones = await (
            from zone in db.Zones.AsNoTracking()
            where zone.Polygon.Intersects(envelope)
            join progress in db.ZoneProgress.AsNoTracking().Where(p => p.UserId == userId) on zone.H3 equals progress.ZoneH3 into progresses
            from progress in progresses.DefaultIfEmpty()
            select new
            {
                zone.H3,
                zone.Polygon,
                Visited = progress == null ? 0 : (int)progress.VisitedCells,
                IsConquered = db.Conquests.Any(c => c.UserId == userId && c.ZoneH3 == zone.H3),
            })
            .ToListAsync(cancellationToken);

        return new ZoneFeatureCollection(
            ZoneFeatureCollection.FeatureCollectionType,
            [.. zones.Select(z => new ZoneFeature(
                ZoneFeature.FeatureType,
                ToGeometry(z.Polygon),
                new ZoneProperties(H3Grid.ToHex(z.H3), StatusOf(z.Visited, z.IsConquered), z.Visited, z.IsConquered, Owner: null, PointsExpireOn: null)))]);
    }

    // RF-21 (P-13). A valid zone nobody has touched yet is answered too (free, geometry from the engine): the runner can
    // tap any hexagon of the map
    public async Task<ZoneDetailResponse> DetailAsync(Guid userId, string h3, CancellationToken cancellationToken)
    {
        var values = await settings.GetNumbersAsync(_detailKeys, cancellationToken);
        var resolution = (int)values[SystemSettingsReader.TerritoryZoneResolution];
        var threshold = (int)values[SystemSettingsReader.TerritoryConquestThreshold];
        if (!H3Grid.TryParseZone(h3, resolution, out var zoneH3))
        {
            throw new FieldValidationException("h3", $"h3 must be a valid H3 cell of resolution {resolution} in hexadecimal.");
        }

        var totalConquerors = await db.Zones.AsNoTracking().Where(z => z.H3 == zoneH3).Select(z => (int?)z.TotalConquerors).SingleOrDefaultAsync(cancellationToken) ?? 0;
        var progress = await db.ZoneProgress.AsNoTracking()
            .Where(p => p.UserId == userId && p.ZoneH3 == zoneH3)
            .Select(p => new { p.CellMask, p.VisitedCells })
            .SingleOrDefaultAsync(cancellationToken);
        var conqueredAt = await db.Conquests.AsNoTracking()
            .Where(c => c.UserId == userId && c.ZoneH3 == zoneH3)
            .Select(c => (DateTimeOffset?)c.ConqueredAt)
            .SingleOrDefaultAsync(cancellationToken);
        var top = await TopAsync(zoneH3, (int)values[SystemSettingsReader.TerritoryOwnershipWindowDays], cancellationToken);

        var boundary = H3Grid.ZoneBoundary(zoneH3);
        var center = H3Grid.ZoneCenter(zoneH3);
        var visited = progress?.VisitedCells ?? 0;
        return new ZoneDetailResponse(
            H3Grid.ToHex(zoneH3),
            new ZoneGeometry(ZoneGeometry.PolygonType, [[.. boundary.Append(boundary[0]).Select(p => new[] { p.Lon, p.Lat })]]),
            [center.Lon, center.Lat],
            StatusOf(visited, conqueredAt is not null),
            new ZoneProgressResponse(progress?.CellMask ?? 0, visited, threshold),
            conqueredAt,
            totalConquerors,
            Owner: null,
            PointsExpireOn: null,
            top);
    }

    // P-15: zones owned and at risk come with the dominion of CTZ-50
    public async Task<TerritorySummaryResponse> SummaryAsync(Guid userId, CancellationToken cancellationToken)
    {
        var conquered = await db.Conquests.CountAsync(c => c.UserId == userId, cancellationToken);
        var inProgress = await db.ZoneProgress
            .CountAsync(p => p.UserId == userId && !db.Conquests.Any(c => c.UserId == userId && c.ZoneH3 == p.ZoneH3), cancellationToken);
        return new TerritorySummaryResponse(conquered, inProgress, ZonesOwned: 0, ZonesAtRisk: 0);
    }

    public async Task<ConquestPage> ConquestsAsync(Guid userId, ConquestListQuery query, CancellationToken cancellationToken)
    {
        var conquests = db.Conquests.AsNoTracking().Where(c => c.UserId == userId);
        if (query.Cursor is not null && ConquestCursor.TryParse(query.Cursor, out var cursor))
        {
            conquests = conquests.Where(c => c.ConqueredAt < cursor.ConqueredAt || (c.ConqueredAt == cursor.ConqueredAt && c.Id < cursor.Id));
        }

        var page = await conquests
            .OrderByDescending(c => c.ConqueredAt).ThenByDescending(c => c.Id)
            .Take(query.Limit + 1)
            .Select(c => new { c.Id, c.ZoneH3, c.ConqueredAt, c.ActivityId })
            .ToListAsync(cancellationToken);

        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;
        return new ConquestPage(
            [.. items.Select(c =>
            {
                var center = H3Grid.ZoneCenter(c.ZoneH3);
                return new ConquestItem(H3Grid.ToHex(c.ZoneH3), [center.Lon, center.Lat], c.ConqueredAt, c.ActivityId);
            })],
            hasMore ? new ConquestCursor(items[^1].ConqueredAt, items[^1].Id).Encode() : null);
    }

    // LLD §4.3: the points of a runner in a zone are their sub-cell visits of the last territory.ownership_window_days days
    // (game calendar). Ties go to who reached those points first
    private async Task<IReadOnlyList<ZoneRunnerResponse>> TopAsync(long zoneH3, int windowDays, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), GameCalendar.TimeZone).DateTime);
        var windowStart = today.AddDays(-windowDays);
        var top = await (
            from visit in db.CellVisits.AsNoTracking()
            where visit.ZoneH3 == zoneH3 && visit.VisitDate >= windowStart
            group visit by visit.UserId into runner
            select new { UserId = runner.Key, Points = runner.Count(), FirstVisit = runner.Min(v => v.Id) } into points
            join profile in db.Profiles.AsNoTracking() on points.UserId equals profile.UserId
            orderby points.Points descending, points.FirstVisit
            select new ZoneRunnerResponse(points.UserId, profile.Handle, points.Points))
            .Take(_topSize)
            .ToListAsync(cancellationToken);
        return top;
    }

    private static ZoneStatus StatusOf(int visited, bool isConquered) =>
        isConquered ? ZoneStatus.Conquered : visited > 0 ? ZoneStatus.InProgress : ZoneStatus.Free;

    private static ZoneGeometry ToGeometry(Polygon polygon) =>
        new(ZoneGeometry.PolygonType, [[.. polygon.ExteriorRing.Coordinates.Select(c => new[] { c.X, c.Y })]]);
}
