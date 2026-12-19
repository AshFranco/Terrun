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

// LLD §3.3 (CTZ-41, RF-19, RF-21, D-41; dominion CTZ-50, RF-22, D-43): what the map, the zone sheet and the runner's
// territory show
public sealed class TerritoryQueryService(TerrunDbContext db, SystemSettingsReader settings, TimeProvider clock, NeighborhoodQueryService neighborhoods)
{
    private const int _wgs84Srid = 4326;
    private const int _topSize = 5;

    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(_wgs84Srid);

    private static readonly string[] _keys =
    [
        SystemSettingsReader.TerritoryZoneResolution,
        SystemSettingsReader.TerritoryConquestThreshold,
        SystemSettingsReader.TerritoryOwnershipWindowDays,
        SystemSettingsReader.TerritoryAtRiskDays,
        SystemSettingsReader.TerritoryAtRiskMargin,
        SystemSettingsReader.MapMaxZonesPerBbox,
    ];

    // RNF-05: up to map.max_zones_per_bbox zones in less than a second. The limit is checked on the area of the box (not
    // on the data), so the app always knows when to ask the runner to zoom in
    public async Task<ZoneFeatureCollection> MapAsync(Guid userId, BoundingBox box, CancellationToken cancellationToken)
    {
        var rules = await RulesAsync(cancellationToken);
        if (H3Grid.EstimateZonesInBox(box.MinLon, box.MinLat, box.MaxLon, box.MaxLat, rules.Resolution) > rules.MaxZonesPerBbox)
        {
            throw new BusinessRuleException(ErrorCodes.BboxTooLarge, $"The map area holds more than {rules.MaxZonesPerBbox} zones; zoom in.");
        }

        var envelope = _geometry.ToGeometry(new Envelope(box.MinLon, box.MaxLon, box.MinLat, box.MaxLat));
        var zones = await (
            from zone in db.Zones.AsNoTracking()
            where zone.Polygon.Intersects(envelope)
            join progress in db.ZoneProgress.AsNoTracking().Where(p => p.UserId == userId) on zone.H3 equals progress.ZoneH3 into progresses
            from progress in progresses.DefaultIfEmpty()
            join ownership in db.ZoneOwnerships.AsNoTracking() on zone.H3 equals ownership.ZoneH3 into ownerships
            from ownership in ownerships.DefaultIfEmpty()
            join owner in db.Profiles.AsNoTracking() on ownership.OwnerId equals owner.UserId into owners
            from owner in owners.DefaultIfEmpty()
            select new
            {
                zone.H3,
                zone.Polygon,
                Visited = progress == null ? 0 : (int)progress.VisitedCells,
                IsConquered = db.Conquests.Any(c => c.UserId == userId && c.ZoneH3 == zone.H3),
                OwnerId = ownership == null ? null : ownership.OwnerId,
                OwnerHandle = owner == null ? null : owner.Handle,
                OwnerPoints = ownership == null ? 0 : ownership.OwnerPoints,
            })
            .ToListAsync(cancellationToken);

        var mine = await OwnedFactsAsync(userId, [.. zones.Where(z => z.OwnerId == userId).Select(z => z.H3)], rules, cancellationToken);
        return new ZoneFeatureCollection(
            ZoneFeatureCollection.FeatureCollectionType,
            [.. zones.Select(z => new ZoneFeature(
                ZoneFeature.FeatureType,
                ToGeometry(z.Polygon),
                new ZoneProperties(
                    H3Grid.ToHex(z.H3),
                    StatusOf(userId, z.OwnerId, z.Visited, z.IsConquered),
                    z.Visited,
                    z.IsConquered,
                    z.OwnerId is { } id && z.OwnerHandle is { } handle ? new ZoneRunnerResponse(id, handle, z.OwnerPoints) : null,
                    mine.TryGetValue(z.H3, out var facts) ? facts.ExpiresOn : null)))]);
    }

    // RF-21 (P-13). A valid zone nobody has touched yet is answered too (free, geometry from the engine): the runner can
    // tap any hexagon of the map
    public async Task<ZoneDetailResponse> DetailAsync(Guid userId, string h3, CancellationToken cancellationToken)
    {
        var rules = await RulesAsync(cancellationToken);
        var zoneH3 = ParseZone(h3, rules);

        var totalConquerors = await db.Zones.AsNoTracking().Where(z => z.H3 == zoneH3).Select(z => (int?)z.TotalConquerors).SingleOrDefaultAsync(cancellationToken) ?? 0;
        var progress = await db.ZoneProgress.AsNoTracking()
            .Where(p => p.UserId == userId && p.ZoneH3 == zoneH3)
            .Select(p => new { p.CellMask, p.VisitedCells })
            .SingleOrDefaultAsync(cancellationToken);
        var conqueredAt = await db.Conquests.AsNoTracking()
            .Where(c => c.UserId == userId && c.ZoneH3 == zoneH3)
            .Select(c => (DateTimeOffset?)c.ConqueredAt)
            .SingleOrDefaultAsync(cancellationToken);
        var owner = await (
            from ownership in db.ZoneOwnerships.AsNoTracking()
            where ownership.ZoneH3 == zoneH3 && ownership.OwnerId != null
            join profile in db.Profiles.AsNoTracking() on ownership.OwnerId equals profile.UserId
            select new ZoneRunnerResponse(profile.UserId, profile.Handle, ownership.OwnerPoints))
            .SingleOrDefaultAsync(cancellationToken);
        var top = await TopAsync(zoneH3, rules.WindowDays, cancellationToken);
        DateOnly? expiresOn = owner?.Id == userId
            ? (await OwnedFactsAsync(userId, [zoneH3], rules, cancellationToken)).GetValueOrDefault(zoneH3)?.ExpiresOn
            : null;
        var neighborhood = await neighborhoods.OfZoneAsync(zoneH3, cancellationToken);

        var boundary = H3Grid.ZoneBoundary(zoneH3);
        var center = H3Grid.ZoneCenter(zoneH3);
        var visited = progress?.VisitedCells ?? 0;
        var mask = progress?.CellMask ?? 0;
        return new ZoneDetailResponse(
            H3Grid.ToHex(zoneH3),
            Polygon(boundary),
            [.. Enumerable.Range(0, H3Grid.SubCellsPerZone)
                .Select(position => new SubCellResponse(position, Polygon(H3Grid.SubCellBoundary(zoneH3, position)), (mask & ZoneMask.Bit(position)) != 0))],
            [center.Lon, center.Lat],
            StatusOf(userId, owner?.Id, visited, conqueredAt is not null),
            new ZoneProgressResponse(mask, visited, rules.ConquestThreshold),
            conqueredAt,
            totalConquerors,
            owner,
            expiresOn,
            top,
            neighborhood);
    }

    // CTZ-54 (P-13): the latest gains, steals, defenses and losses of a zone, newest first. The crowns its change moved
    // belong to the neighborhood (CTZ-94), not to the history of the zone
    public async Task<IReadOnlyList<ZoneEventResponse>> EventsAsync(string h3, ZoneEventListQuery query, CancellationToken cancellationToken)
    {
        var zoneH3 = ParseZone(h3, await RulesAsync(cancellationToken));
        var events = await (
            from e in db.ZoneEvents.AsNoTracking()
            where e.ZoneH3 == zoneH3 && e.NeighborhoodId == null
            join user in db.Profiles.AsNoTracking() on e.UserId equals user.UserId into users
            from user in users.DefaultIfEmpty()
            join previous in db.Profiles.AsNoTracking() on e.PreviousOwnerId equals previous.UserId into previousOwners
            from previous in previousOwners.DefaultIfEmpty()
            orderby e.OccurredAt descending, e.Id descending
            select new
            {
                e.Type,
                UserId = user == null ? (Guid?)null : user.UserId,
                UserHandle = user == null ? null : user.Handle,
                PreviousId = previous == null ? (Guid?)null : previous.UserId,
                PreviousHandle = previous == null ? null : previous.Handle,
                e.Points,
                e.OccurredAt,
            })
            .Take(query.Limit)
            .ToListAsync(cancellationToken);

        return [.. events.Select(e => new ZoneEventResponse(
            e.Type,
            e.UserId is { } u ? new ZoneEventRunner(u, e.UserHandle!) : null,
            e.PreviousId is { } p ? new ZoneEventRunner(p, e.PreviousHandle!) : null,
            e.Points,
            e.OccurredAt))];
    }

    // P-15. At risk (D-43): its points start to expire within territory.at_risk_days days, or the second runner is
    // territory.at_risk_margin points or fewer behind
    public async Task<TerritorySummaryResponse> SummaryAsync(Guid userId, CancellationToken cancellationToken)
    {
        var rules = await RulesAsync(cancellationToken);
        var conquered = await db.Conquests.CountAsync(c => c.UserId == userId, cancellationToken);
        var inProgress = await db.ZoneProgress
            .CountAsync(p => p.UserId == userId && !db.Conquests.Any(c => c.UserId == userId && c.ZoneH3 == p.ZoneH3), cancellationToken);
        var owned = await OwnedZonesOfAsync(userId, cancellationToken);
        var facts = await OwnedFactsAsync(userId, owned, rules, cancellationToken);
        return new TerritorySummaryResponse(conquered, inProgress, owned.Length, facts.Values.Count(f => f.IsAtRisk));
    }

    // LLD §3.2 /me/owned-zones (P1): the zones the runner dominates, the ones about to be lost first
    public async Task<IReadOnlyList<OwnedZoneItem>> OwnedZonesAsync(Guid userId, CancellationToken cancellationToken)
    {
        var rules = await RulesAsync(cancellationToken);
        var owned = await db.ZoneOwnerships.AsNoTracking()
            .Where(o => o.OwnerId == userId)
            .Select(o => new { o.ZoneH3, o.OwnedSince })
            .ToListAsync(cancellationToken);
        var facts = await OwnedFactsAsync(userId, [.. owned.Select(o => o.ZoneH3)], rules, cancellationToken);

        return [.. owned
            .Where(o => facts.ContainsKey(o.ZoneH3))
            .Select(o =>
            {
                var f = facts[o.ZoneH3];
                var center = H3Grid.ZoneCenter(o.ZoneH3);
                return new OwnedZoneItem(H3Grid.ToHex(o.ZoneH3), [center.Lon, center.Lat], f.Points, f.Margin, o.OwnedSince, f.ExpiresOn, f.IsAtRisk);
            })
            .OrderBy(z => z.PointsExpireOn)
            .ThenBy(z => z.H3, StringComparer.Ordinal)];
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

    private Task<long[]> OwnedZonesOfAsync(Guid userId, CancellationToken cancellationToken) =>
        db.ZoneOwnerships.AsNoTracking().Where(o => o.OwnerId == userId).Select(o => o.ZoneH3).ToArrayAsync(cancellationToken);

    // For the zones the runner owns: their points, the margin over the second, the day their oldest point leaves the
    // window (the first day the zone can be lost for inactivity) and whether it is at risk. One query for all of them
    private async Task<Dictionary<long, OwnedFacts>> OwnedFactsAsync(Guid userId, long[] zones, Rules rules, CancellationToken cancellationToken)
    {
        if (zones.Length == 0)
        {
            return [];
        }

        var today = GameCalendar.DayOf(clock.GetUtcNow());
        var windowStart = today.AddDays(-rules.WindowDays);
        var standings = await db.CellVisits.AsNoTracking()
            .Where(v => zones.Contains(v.ZoneH3) && v.VisitDate >= windowStart)
            .GroupBy(v => new { v.ZoneH3, v.UserId })
            .Select(g => new { g.Key.ZoneH3, g.Key.UserId, Points = g.Count(), Oldest = g.Min(v => v.VisitDate) })
            .ToListAsync(cancellationToken);

        var facts = new Dictionary<long, OwnedFacts>();
        foreach (var zone in standings.GroupBy(s => s.ZoneH3))
        {
            var own = zone.SingleOrDefault(s => s.UserId == userId);
            if (own is null)
            {
                continue;
            }

            var second = zone.Where(s => s.UserId != userId).Select(s => s.Points).DefaultIfEmpty(0).Max();
            var margin = own.Points - second;
            var expiresOn = own.Oldest.AddDays(rules.WindowDays + 1);
            var isAtRisk = expiresOn <= today.AddDays(rules.AtRiskDays) || (second > 0 && margin <= rules.AtRiskMargin);
            facts[zone.Key] = new OwnedFacts(own.Points, margin, expiresOn, isAtRisk);
        }

        return facts;
    }

    // LLD §4.3: the points of a runner in a zone are their sub-cell visits of the last territory.ownership_window_days days
    // (game calendar). Ties go to who reached those points first
    private async Task<IReadOnlyList<ZoneRunnerResponse>> TopAsync(long zoneH3, int windowDays, CancellationToken cancellationToken)
    {
        var windowStart = GameCalendar.DayOf(clock.GetUtcNow()).AddDays(-windowDays);
        return await (
            from visit in db.CellVisits.AsNoTracking()
            where visit.ZoneH3 == zoneH3 && visit.VisitDate >= windowStart
            group visit by visit.UserId into runner
            select new { UserId = runner.Key, Points = runner.Count(), FirstVisit = runner.Max(v => v.Id) } into points
            join profile in db.Profiles.AsNoTracking() on points.UserId equals profile.UserId
            orderby points.Points descending, points.FirstVisit
            select new ZoneRunnerResponse(points.UserId, profile.Handle, points.Points))
            .Take(_topSize)
            .ToListAsync(cancellationToken);
    }

    private async Task<Rules> RulesAsync(CancellationToken cancellationToken)
    {
        var values = await settings.GetNumbersAsync(_keys, cancellationToken);
        return new Rules(
            Resolution: (int)values[SystemSettingsReader.TerritoryZoneResolution],
            ConquestThreshold: (int)values[SystemSettingsReader.TerritoryConquestThreshold],
            WindowDays: (int)values[SystemSettingsReader.TerritoryOwnershipWindowDays],
            AtRiskDays: (int)values[SystemSettingsReader.TerritoryAtRiskDays],
            AtRiskMargin: (int)values[SystemSettingsReader.TerritoryAtRiskMargin],
            MaxZonesPerBbox: values[SystemSettingsReader.MapMaxZonesPerBbox]);
    }

    private static long ParseZone(string h3, Rules rules) =>
        H3Grid.TryParseZone(h3, rules.Resolution, out var zoneH3)
            ? zoneH3
            : throw new FieldValidationException("h3", $"h3 must be a valid H3 cell of resolution {rules.Resolution} in hexadecimal.");

    private static ZoneStatus StatusOf(Guid userId, Guid? ownerId, int visited, bool isConquered) =>
        ownerId == userId ? ZoneStatus.OwnedByMe
        : ownerId is not null ? ZoneStatus.OwnedByOther
        : isConquered ? ZoneStatus.Conquered
        : visited > 0 ? ZoneStatus.InProgress
        : ZoneStatus.Free;

    // GeoJSON polygon: [lon, lat], closed (the first vertex repeated at the end)
    private static ZoneGeometry Polygon(IReadOnlyList<Terrun.Engine.Tracks.GeoPoint> boundary) =>
        new(ZoneGeometry.PolygonType, [[.. boundary.Append(boundary[0]).Select(p => new[] { p.Lon, p.Lat })]]);

    private static ZoneGeometry ToGeometry(Polygon polygon) =>
        new(ZoneGeometry.PolygonType, [[.. polygon.ExteriorRing.Coordinates.Select(c => new[] { c.X, c.Y })]]);

    private sealed record Rules(int Resolution, int ConquestThreshold, int WindowDays, int AtRiskDays, int AtRiskMargin, double MaxZonesPerBbox);

    private sealed record OwnedFacts(int Points, int Margin, DateOnly ExpiresOn, bool IsAtRisk);
}
