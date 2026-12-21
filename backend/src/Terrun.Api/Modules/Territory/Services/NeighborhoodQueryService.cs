using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Domain.Errors;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Territory.Services;

// LLD §3.2 and §3.3 (CTZ-94, RF-23, D-72): what the layer of neighborhoods (P-07), the neighborhood screen (P-34) and the
// runner's neighborhoods show. The table of a neighborhood counts the zones each runner dominates there now
public sealed class NeighborhoodQueryService(TerrunDbContext db, SystemSettingsReader settings)
{
    private const int _wgs84Srid = 4326;
    private const int _topSize = 10;

    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(_wgs84Srid);

    // The game has a handful of neighborhoods, so the box only filters them (no limit like the zones of the map); without a
    // box come all of them, for the neighborhood picker of P-23 (CTZ-45)
    public async Task<NeighborhoodFeatureCollection> MapAsync(BoundingBox? box, CancellationToken cancellationToken)
    {
        var query = db.Neighborhoods.AsNoTracking();
        if (box is { } area)
        {
            var envelope = _geometry.ToGeometry(new Envelope(area.MinLon, area.MaxLon, area.MinLat, area.MaxLat));
            query = query.Where(n => n.Boundary.Intersects(envelope));
        }

        var neighborhoods = await query
            .OrderBy(n => n.Name)
            .Select(n => new { n.Id, n.Name, n.Slug, n.Boundary })
            .ToListAsync(cancellationToken);
        var rulers = await RulersAsync([.. neighborhoods.Select(n => n.Id)], cancellationToken);

        return new NeighborhoodFeatureCollection(
            NeighborhoodFeatureCollection.FeatureCollectionType,
            [.. neighborhoods.Select(n => new NeighborhoodFeature(
                NeighborhoodFeature.FeatureType,
                ToGeometry(n.Boundary),
                new NeighborhoodProperties(n.Id, n.Name, n.Slug, rulers.GetValueOrDefault(n.Id))))]);
    }

    public async Task<NeighborhoodDetailResponse> DetailAsync(Guid userId, Guid neighborhoodId, CancellationToken cancellationToken)
    {
        var neighborhood = await db.Neighborhoods.AsNoTracking().SingleOrDefaultAsync(n => n.Id == neighborhoodId, cancellationToken)
            ?? throw new NotFoundException("The neighborhood does not exist.");
        var minZones = await settings.GetAsync<int>(SystemSettingsReader.TerritoryMinZonesForRuler, cancellationToken);
        var ruler = (await RulersAsync([neighborhoodId], cancellationToken)).GetValueOrDefault(neighborhoodId);
        var table = await TableAsync(neighborhoodId, ruler?.Id, cancellationToken);
        var handles = await HandlesAsync([.. table.Take(_topSize).Select(s => s.UserId)], cancellationToken);
        var mine = table.FirstOrDefault(s => s.UserId == userId);
        var center = neighborhood.Boundary.Centroid;

        return new NeighborhoodDetailResponse(
            neighborhood.Id,
            neighborhood.Name,
            neighborhood.Slug,
            neighborhood.City,
            neighborhood.Country,
            ToGeometry(neighborhood.Boundary),
            [center.X, center.Y],
            ruler,
            minZones,
            [.. table.Take(_topSize).Where(s => handles.ContainsKey(s.UserId))
                .Select(s => new NeighborhoodStandingResponse(s.Rank, s.UserId, handles[s.UserId], s.ZonesOwned))],
            mine?.ZonesOwned ?? 0,
            mine?.Rank);
    }

    public async Task<IReadOnlyList<MyNeighborhoodItem>> MineAsync(Guid userId, CancellationToken cancellationToken)
    {
        var neighborhoods = await (
            from ownership in db.ZoneOwnerships.AsNoTracking()
            where ownership.OwnerId == userId
            join zone in db.Zones.AsNoTracking() on ownership.ZoneH3 equals zone.H3
            where zone.NeighborhoodId != null
            join neighborhood in db.Neighborhoods.AsNoTracking() on zone.NeighborhoodId equals neighborhood.Id
            group neighborhood by new { neighborhood.Id, neighborhood.Name, neighborhood.Slug } into n
            select n.Key)
            .ToListAsync(cancellationToken);
        var rulers = await RulersAsync([.. neighborhoods.Select(n => n.Id)], cancellationToken);

        var items = new List<MyNeighborhoodItem>();
        foreach (var n in neighborhoods)
        {
            var ruler = rulers.GetValueOrDefault(n.Id);
            var mine = (await TableAsync(n.Id, ruler?.Id, cancellationToken)).Single(s => s.UserId == userId);
            items.Add(new MyNeighborhoodItem(n.Id, n.Name, n.Slug, mine.ZonesOwned, mine.Rank, ruler?.Id == userId, ruler));
        }

        return [.. items.OrderBy(i => i.MyRank).ThenByDescending(i => i.MyZonesOwned).ThenBy(i => i.Name, StringComparer.Ordinal)];
    }

    // The neighborhood of a zone, for its sheet (P-13); null outside the neighborhoods of the game
    public Task<ZoneNeighborhoodResponse?> OfZoneAsync(long zoneH3, CancellationToken cancellationToken) =>
        (from zone in db.Zones.AsNoTracking()
         where zone.H3 == zoneH3
         join neighborhood in db.Neighborhoods.AsNoTracking() on zone.NeighborhoodId equals neighborhood.Id
         select new ZoneNeighborhoodResponse(neighborhood.Id, neighborhood.Name, neighborhood.Slug))
        .SingleOrDefaultAsync(cancellationToken);

    // Same order the crown follows: more zones first, the ruler first in a tie, then whoever got there first
    private async Task<IReadOnlyList<RankedStanding>> TableAsync(Guid neighborhoodId, Guid? rulerId, CancellationToken cancellationToken)
    {
        var standings = await NeighborhoodStandings.QueryAsync(db, neighborhoodId, cancellationToken);
        return [.. standings
            .OrderByDescending(s => s.ZonesOwned)
            .ThenByDescending(s => s.UserId == rulerId)
            .ThenBy(s => s.ReachedOrder)
            .ThenBy(s => s.UserId)
            .Select((s, i) => new RankedStanding(i + 1, s.UserId, s.ZonesOwned))];
    }

    private async Task<Dictionary<Guid, NeighborhoodRulerResponse>> RulersAsync(Guid[] neighborhoodIds, CancellationToken cancellationToken)
    {
        var rulers = await (
            from ruler in db.NeighborhoodRulers.AsNoTracking()
            where neighborhoodIds.Contains(ruler.NeighborhoodId) && ruler.RulerId != null && ruler.RulerSince != null
            join profile in db.Profiles.AsNoTracking() on ruler.RulerId equals profile.UserId
            select new { ruler.NeighborhoodId, profile.UserId, profile.Handle, ruler.ZonesOwned, Since = ruler.RulerSince!.Value })
            .ToListAsync(cancellationToken);
        return rulers.ToDictionary(r => r.NeighborhoodId, r => new NeighborhoodRulerResponse(r.UserId, r.Handle, r.ZonesOwned, r.Since));
    }

    private Task<Dictionary<Guid, string>> HandlesAsync(Guid[] userIds, CancellationToken cancellationToken) =>
        db.Profiles.AsNoTracking().Where(p => userIds.Contains(p.UserId)).ToDictionaryAsync(p => p.UserId, p => p.Handle, cancellationToken);

    private static NeighborhoodGeometry ToGeometry(MultiPolygon boundary) =>
        new(NeighborhoodGeometry.MultiPolygonType,
            [.. boundary.Geometries.Cast<Polygon>().Select(polygon => (IReadOnlyList<IReadOnlyList<double[]>>)
                [.. new[] { polygon.ExteriorRing }.Concat(polygon.InteriorRings)
                    .Select(ring => (IReadOnlyList<double[]>)[.. ring.Coordinates.Select(c => new[] { c.X, c.Y })])])]);

    private sealed record RankedStanding(int Rank, Guid UserId, int ZonesOwned);
}
