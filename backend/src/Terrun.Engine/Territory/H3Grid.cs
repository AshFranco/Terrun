using System.Globalization;
using H3;
using H3.Extensions;
using H3.Model;
using NetTopologySuite.Geometries;
using Terrun.Engine.Tracks;

namespace Terrun.Engine.Territory;

// LLD §4.2: the zone of a point comes from the H3 index of its sub-cell (cellToParent), never from a geometric
// intersection, because the 7 children of a hexagon do not cover their parent exactly (MT-18). Checked against the
// official h3-py on 2,000 points: same sub-cell, zone, position and vertices (D-40)
public static class H3Grid
{
    public const int SubCellsPerZone = 7;

    public static SubCell Locate(double lat, double lon, int zoneResolution)
    {
        var cell = H3Index.FromLatLng(LatLng.FromCoordinate(new Coordinate(lon, lat)), zoneResolution + 1);
        var zone = cell.GetParentForResolution(zoneResolution);
        return new SubCell(ToLong(zone), ToLong(cell), (int)cell.CellToChildPos(zoneResolution));
    }

    // The hexagon of a zone, counterclockwise and without repeating the first vertex
    public static IReadOnlyList<GeoPoint> ZoneBoundary(long zoneH3) =>
        [.. FromLong(zoneH3).GetCellBoundaryVertices().Select(v => new GeoPoint(v.LatitudeDegrees, v.LongitudeDegrees))];

    // RF-21 (P-13): the hexagon of sub-cell 0..6 of a zone, so the app draws the 7 sub-cells without an H3 library
    public static IReadOnlyList<GeoPoint> SubCellBoundary(long zoneH3, int position)
    {
        _ = ZoneMask.Bit(position);
        var zone = FromLong(zoneH3);
        var cell = zone.ChildPosToCell(position, zone.Resolution + 1);
        return [.. cell.GetCellBoundaryVertices().Select(v => new GeoPoint(v.LatitudeDegrees, v.LongitudeDegrees))];
    }

    public static GeoPoint ZoneCenter(long zoneH3)
    {
        var center = FromLong(zoneH3).ToLatLng();
        return new GeoPoint(center.LatitudeDegrees, center.LongitudeDegrees);
    }

    // LLD §3.3: the API shows a zone as its H3 index in lowercase hexadecimal ("895f5e716bbffff")
    public static string ToHex(long h3) => h3.ToString("x", CultureInfo.InvariantCulture);

    // A valid H3 cell of exactly the zone resolution; anything else (another resolution, an edge, garbage) is rejected
    public static bool TryParseZone(string? hex, int zoneResolution, out long zoneH3)
    {
        zoneH3 = 0;
        if (hex is null || hex.Length is 0 or > 16
            || !ulong.TryParse(hex, NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out var value))
        {
            return false;
        }

        var index = (H3Index)value;
        if (!index.IsValidCell || index.Resolution != zoneResolution)
        {
            return false;
        }

        zoneH3 = ToLong(index);
        return true;
    }

    // RNF-05 and map.max_zones_per_bbox: how many zones fit in a bounding box, from its spherical area and the area of the
    // zone at its center. Independent of the data, so the same box always gets the same answer
    public static double EstimateZonesInBox(double minLon, double minLat, double maxLon, double maxLat, int zoneResolution)
    {
        var boxAreaM2 = Geo.EarthRadiusM * Geo.EarthRadiusM
            * DegreesToRadians(maxLon - minLon)
            * Math.Abs(Math.Sin(DegreesToRadians(maxLat)) - Math.Sin(DegreesToRadians(minLat)));
        var center = Locate((minLat + maxLat) / 2, (minLon + maxLon) / 2, zoneResolution);
        return boxAreaM2 / FromLong(center.ZoneH3).CellAreaInMSquared();
    }

    private static double DegreesToRadians(double degrees) => degrees * Math.PI / 180;

    // H3 cell indexes keep the highest bit at 0, so they fit in the bigint columns of the database
    private static long ToLong(H3Index index) => checked((long)(ulong)index);

    private static H3Index FromLong(long value) => (H3Index)(ulong)value;
}
