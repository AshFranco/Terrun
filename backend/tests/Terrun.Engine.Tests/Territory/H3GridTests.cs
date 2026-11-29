using Terrun.Engine.Territory;

namespace Terrun.Engine.Tests.Territory;

// D-40: the engine must give the same H3 answers as the official library (values from h3-py 4.5.1)
public sealed class H3GridTests
{
    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(6)]
    public void Locate_CenterOfEachSubCell_ReturnsZoneZSubCellAndPosition(int position)
    {
        var center = ZoneZ.Center[position];

        var cell = H3Grid.Locate(center.Lat, center.Lon, ZoneZ.Resolution);

        Assert.Equal(new SubCell(ZoneZ.H3, ZoneZ.SubCellH3[position], position), cell);
    }

    // MT-18: the zone of a point is the H3 parent of its sub-cell, not the hexagon that geometrically contains it
    [Fact]
    [Trait("Case", "MT-18")]
    public void Locate_PointWhoseGeometricZoneIsTheNeighbor_BelongsToTheParentOfItsSubCell()
    {
        var point = ZoneZ.Mt18Point;

        var cell = H3Grid.Locate(point.Lat, point.Lon, ZoneZ.Resolution);
        var geometricZone = H3Grid.Locate(point.Lat, point.Lon, ZoneZ.Resolution - 1).CellH3;

        Assert.Equal(ZoneZ.NeighborH3, geometricZone);
        Assert.Equal(new SubCell(ZoneZ.H3, ZoneZ.SubCellH3[1], 1), cell);
    }

    [Fact]
    public void ZoneCenter_ZoneZ_IsTheCenterOfItsSubCell0()
    {
        var center = H3Grid.ZoneCenter(ZoneZ.H3);

        Assert.Equal(10.000723397994086, center.Lat, 9);
        Assert.Equal(-59.999657179766125, center.Lon, 9);
    }

    [Fact]
    public void ZoneBoundary_ZoneZ_IsAHexagonAroundItsCenter()
    {
        var boundary = H3Grid.ZoneBoundary(ZoneZ.H3);
        var center = H3Grid.ZoneCenter(ZoneZ.H3);

        Assert.Equal(6, boundary.Count);
        Assert.All(boundary, vertex =>
        {
            // Resolution 9 hexagons have edges of about 200 m, so every vertex is 150-250 m from the center
            var distance = Terrun.Engine.Tracks.Geo.HaversineM(center.Lat, center.Lon, vertex.Lat, vertex.Lon);
            Assert.InRange(distance, 150, 250);
        });
    }
}
