using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Engine.Tracks;

namespace Terrun.Api.Modules.Activities.Services;

// LLD §7.2 and D-29 (MT-21): the route as GeoJSON. The owner gets it complete; anyone else gets it without the first and
// the last privacy.route_trim_m meters, or no geometry when it is too short. Shared by /activities/{id}/route and /feed,
// so no response ever shows the trimmed part (criterion of CTZ-61), nor the points in the owner's privacy zones (CTZ-75)
public static class RouteView
{
    public static RouteResponse For(LineString? route, bool isOwner, int trimM, IEnumerable<HiddenArea> ownerAreas)
    {
        if (route is null)
        {
            return new RouteResponse(RouteResponse.FeatureType, null, new RouteProperties(IsTrimmed: false, trimM));
        }

        IReadOnlyList<GeoPoint> points = [.. route.Coordinates.Select(c => new GeoPoint(c.Y, c.X))];
        if (!isOwner)
        {
            points = RouteTrimmer.HideAreas(RouteTrimmer.TrimForOthers(points, trimM), [.. ownerAreas]);
        }

        var geometry = points.Count >= 2 ? new RouteGeometry(RouteGeometry.LineStringType, [.. points.Select(p => new[] { p.Lon, p.Lat })]) : null;
        return new RouteResponse(RouteResponse.FeatureType, geometry, new RouteProperties(IsTrimmed: !isOwner, trimM));
    }
}
