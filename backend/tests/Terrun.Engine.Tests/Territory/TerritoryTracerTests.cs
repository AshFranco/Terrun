using Terrun.Engine.Territory;
using Terrun.Engine.Tests.Tracks;
using Terrun.Engine.Tracks;

namespace Terrun.Engine.Tests.Territory;

// LLD §4.2 (CTZ-40): from the cleaned track to the sub-cells. Expected cells come from docs/qa/04-CASOS (h3-py)
public sealed class TerritoryTracerTests
{
    // MT-06: 1 -> 0 -> 2 -> 0 -> 3 touches 4 sub-cells of Z: in progress 4/7, no conquest
    [Fact]
    [Trait("Case", "MT-06")]
    public void Trace_RouteThroughSubCells1023_TouchesFourSubCellsOfZoneZ()
    {
        var points = ZoneZ.Route(1, 0, 2, 0, 3);

        var cells = Trace(points);
        var mask = ZoneMask.Of(cells.Select(c => c.Position));

        Assert.All(cells, c => Assert.Equal(ZoneZ.H3, c.ZoneH3));
        Assert.Equal([1, 0, 2, 3], cells.Select(c => c.Position));
        Assert.Equal(4, ZoneMask.Count(mask));
        Assert.False(ZoneMask.IsConquered(mask, ZoneZ.Rules.ConquestThreshold));
    }

    // MT-07: a second activity 0 -> 4 -> 0 -> 4 adds sub-cell 4; with the 4 of MT-06 the zone reaches 5/7
    [Fact]
    [Trait("Case", "MT-07")]
    public void Trace_SecondRouteAddingSubCell4_CompletesFiveOfSevenWithMt06()
    {
        var first = Trace(ZoneZ.Route(1, 0, 2, 0, 3));
        var second = Trace(ZoneZ.Route(0, 4, 0, 4));

        var mask = ZoneMask.Of(first.Concat(second).Select(c => c.Position));

        Assert.Equal([0, 4], second.Select(c => c.Position));
        Assert.Equal(0b0011111, mask);
        Assert.True(ZoneMask.IsConquered(mask, ZoneZ.Rules.ConquestThreshold));
    }

    // MT-08: the same route again changes nothing
    [Fact]
    [Trait("Case", "MT-08")]
    public void Trace_RepeatingTheRouteOfMt07_LeavesTheMaskUnchanged()
    {
        var before = ZoneMask.Of(Trace(ZoneZ.Route(1, 0, 2, 0, 3)).Concat(Trace(ZoneZ.Route(0, 4, 0, 4))).Select(c => c.Position));

        var after = before | ZoneMask.Of(Trace(ZoneZ.Route(0, 4, 0, 4)).Select(c => c.Position));

        Assert.Equal(before, after);
    }

    // Two points 214 m apart (sub-cells 1 and 2): without densifying, sub-cell 0 in between would be skipped
    [Fact]
    public void Trace_LongLegBetweenTwoSubCells_DensifiesAndTouchesTheOneInBetween()
    {
        var cells = Trace(ZoneZ.Route(1, 2));

        Assert.Equal([1, 0, 2], cells.Select(c => c.Position));
    }

    // MT-03: a leg at more than anticheat.max_speed_kmh adds no territory
    [Fact]
    public void Trace_InvalidLegTooFast_AddsNoTerritory()
    {
        var points = ZoneZ.Route(1, 0, 2);
        points[2] = points[2] with { RecordedAt = points[1].RecordedAt.AddSeconds(10) };

        var cells = Trace(points);

        Assert.Equal([1, 0], cells.Select(c => c.Position));
    }

    // MT-14: the gap between two segments (a pause) is not walked
    [Fact]
    public void Trace_PauseBetweenSegments_DoesNotAddTheCellsOfTheGap()
    {
        // 30 s standing in sub-cell 1, a 10-minute pause, then 30 s standing in sub-cell 2 (214 m away, through sub-cell 0)
        var (one, two) = (ZoneZ.Center[1], ZoneZ.Center[2]);
        List<TrackPoint> points =
        [
            new(0, 0, Track.Start, one.Lat, one.Lon, 5),
            new(1, 0, Track.Start.AddSeconds(30), one.Lat, one.Lon, 5),
            new(2, 1, Track.Start.AddSeconds(630), two.Lat, two.Lon, 5),
            new(3, 1, Track.Start.AddSeconds(660), two.Lat, two.Lon, 5),
        ];

        var cells = Trace(points);

        Assert.Equal([1, 2], cells.Select(c => c.Position));
    }

    [Fact]
    public void Trace_SinglePoint_AddsNoTerritory()
    {
        Assert.Empty(Trace(ZoneZ.Route(0)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-10)]
    public void Trace_DensifyStepNotPositive_Throws(double step)
    {
        var points = ZoneZ.Route(1, 0);

        Assert.Throws<ArgumentOutOfRangeException>(() =>
            TerritoryTracer.Trace(points, TrackCleaner.Clean(points, Track.Rules), ZoneZ.Rules with { DensifyStepM = step }));
    }

    private static IReadOnlyList<SubCell> Trace(List<TrackPoint> points) =>
        TerritoryTracer.Trace(points, TrackCleaner.Clean(points, Track.Rules), ZoneZ.Rules);
}
