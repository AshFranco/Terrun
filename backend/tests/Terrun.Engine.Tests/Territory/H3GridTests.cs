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

    [Fact]
    public void ToHex_ZoneZ_IsTheLowercaseH3String()
    {
        Assert.Equal("895f5e716bbffff", H3Grid.ToHex(ZoneZ.H3));
    }

    [Theory]
    [InlineData("895f5e716bbffff")]
    [InlineData("895F5E716BBFFFF")]
    public void TryParseZone_ValidZoneOfResolution9_ReturnsItsIndex(string hex)
    {
        Assert.True(H3Grid.TryParseZone(hex, ZoneZ.Resolution, out var zone));
        Assert.Equal(ZoneZ.H3, zone);
    }

    // A sub-cell (resolution 10), an invalid index, not hexadecimal, too long, empty and null
    [Theory]
    [InlineData("8a5f5e716b87fff")]
    [InlineData("895f5e716bbfffe")]
    [InlineData("zone-z")]
    [InlineData("895f5e716bbffff00")]
    [InlineData("")]
    [InlineData(null)]
    public void TryParseZone_NotAZoneOfResolution9_ReturnsFalse(string? hex)
    {
        Assert.False(H3Grid.TryParseZone(hex, ZoneZ.Resolution, out _));
    }

    // A box of 0.01° × 0.01° at latitude 10: R² × Δλ × (sin φ2 − sin φ1) = 1,217,631.6 m². Its center (10.005, -59.995)
    // falls in zone 895f5e71603ffff, of 98,995.88 m² (h3-py cell_area) -> 12.2998 zones
    [Fact]
    public void EstimateZonesInBox_BoxOfOneHundredthOfADegree_IsAbout12Zones()
    {
        var estimate = H3Grid.EstimateZonesInBox(-60.0, 10.0, -59.99, 10.01, ZoneZ.Resolution);

        Assert.Equal(12.2998, estimate, 3);
    }

    // h3-py: child_pos_to_cell(Z, 10, 3) = 8a5f5e716b9ffff, first vertex (10.001180708789384, -59.999132870363916)
    [Fact]
    public void SubCellBoundary_Position3OfZoneZ_IsTheHexagonOfThatSubCell()
    {
        var boundary = H3Grid.SubCellBoundary(ZoneZ.H3, 3);

        Assert.Equal(6, boundary.Count);
        Assert.Equal(10.001180708789384, boundary[0].Lat, 9);
        Assert.Equal(-59.999132870363916, boundary[0].Lon, 9);
        Assert.Equal(new SubCell(ZoneZ.H3, ZoneZ.SubCellH3[3], 3), H3Grid.Locate(ZoneZ.Center[3].Lat, ZoneZ.Center[3].Lon, ZoneZ.Resolution));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(7)]
    public void SubCellBoundary_PositionOutsideZeroToSix_Throws(int position)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => H3Grid.SubCellBoundary(ZoneZ.H3, position));
    }
}
