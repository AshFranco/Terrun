using Terrun.Engine.Tests.Tracks;
using Terrun.Engine.Tracks;

namespace Terrun.Engine.Tests.Territory;

// Reference data of docs/qa/04-CASOS/MT-06.md, computed with the official h3-py 4.5.1 (not with this engine): zone Z is
// the resolution 9 hexagon that contains the test origin (10.0, -60.0); Center[n] is the center of its sub-cell n
internal static class ZoneZ
{
    public const long H3 = 618670896700981247;                // 895f5e716bbffff
    public const long NeighborH3 = 618670896699408383;        // 895f5e716a3ffff
    public const int Resolution = 9;

    public static readonly GeoPoint[] Center =
    [
        new(10.0007234, -59.9996572),
        new(10.0015740, -60.0003750),
        new(10.0009840, -59.9985118),
        new(10.0018347, -59.9992296),
        new(9.9996121, -60.0000847),
        new(10.0004628, -60.0008025),
        new(9.9998727, -59.9989394),
    ];

    public static readonly long[] SubCellH3 =
    [
        623174496328122367, 623174496328155135, 623174496328187903, 623174496328220671,
        623174496328253439, 623174496328286207, 623174496328318975,
    ];

    // MT-18: inside sub-cell 1 of Z, but geometrically inside the neighbor zone
    public static readonly GeoPoint Mt18Point = new(10.002034040858778, -60.00067145489001);

    // LLD §2.4 seed: resolution 9, a point every 10 m, 5 of 7 to conquer
    public static readonly Terrun.Engine.Territory.TerritoryRules Rules = new(ZoneResolution: Resolution, DensifyStepM: 10, ConquestThreshold: 5);

    // A route through the given sub-cell centers at 2 m/s, one point per center (all legs valid)
    public static List<TrackPoint> Route(params int[] positions)
    {
        var points = new List<TrackPoint>();
        var seconds = 0.0;
        for (var i = 0; i < positions.Length; i++)
        {
            var center = Center[positions[i]];
            if (i > 0)
            {
                var previous = Center[positions[i - 1]];
                seconds += Geo.HaversineM(previous.Lat, previous.Lon, center.Lat, center.Lon) / 2;
            }

            points.Add(new TrackPoint(i, 0, Track.Start.AddSeconds(seconds), center.Lat, center.Lon, 5));
        }

        return points;
    }
}
