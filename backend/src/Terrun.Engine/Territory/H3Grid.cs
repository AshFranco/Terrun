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

    public static GeoPoint ZoneCenter(long zoneH3)
    {
        var center = FromLong(zoneH3).ToLatLng();
        return new GeoPoint(center.LatitudeDegrees, center.LongitudeDegrees);
    }

    // H3 cell indexes keep the highest bit at 0, so they fit in the bigint columns of the database
    private static long ToLong(H3Index index) => checked((long)(ulong)index);

    private static H3Index FromLong(long value) => (H3Index)(ulong)value;
}
