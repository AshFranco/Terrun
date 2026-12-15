using Terrun.Engine.Territory;

namespace Terrun.Engine.Tests.Territory;

public sealed class ZoneMaskTests
{
    [Fact]
    public void Of_Positions1023_SetsBits0To3()
    {
        Assert.Equal(0b0001111, ZoneMask.Of([1, 0, 2, 3]));
    }

    [Fact]
    public void Of_RepeatedPositions_SetsEachBitOnce()
    {
        Assert.Equal(0b0010001, ZoneMask.Of([0, 4, 0, 4]));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(7)]
    public void Bit_PositionOutsideZeroToSix_Throws(int position)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ZoneMask.Bit(position));
    }

    [Theory]
    [InlineData(0, 0)]
    [InlineData(0b0001111, 4)]
    [InlineData(0b0011111, 5)]
    [InlineData(ZoneMask.Full, 7)]
    public void Count_Mask_CountsTheVisitedSubCells(int mask, int expected)
    {
        Assert.Equal(expected, ZoneMask.Count(mask));
    }

    // RF-20 with territory.conquest_threshold = 5: 4 of 7 is in progress (MT-06), 5 of 7 conquers (MT-07)
    [Theory]
    [InlineData(0b0001111, false)]
    [InlineData(0b0011111, true)]
    [InlineData(ZoneMask.Full, true)]
    public void IsConquered_ThresholdOf5_NeedsFiveSubCells(int mask, bool expected)
    {
        Assert.Equal(expected, ZoneMask.IsConquered(mask, threshold: 5));
    }
}
