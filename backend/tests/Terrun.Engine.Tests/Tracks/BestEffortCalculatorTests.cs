using Terrun.Engine.Tracks;

namespace Terrun.Engine.Tests.Tracks;

// CTZ-75 (LLD §9, MT-16): the fastest stretch of a distance inside an activity
public sealed class BestEffortCalculatorTests
{
    // 10 km with a faster middle: 2.5 km at 2.5 m/s, 5 km at 4 m/s (1,250 s) and 2.5 km at 2.5 m/s
    [Fact]
    [Trait("Case", "MT-16")]
    public void FastestS_FiveKilometersInsideATenKilometerRun_IsTheFastestWindow()
    {
        var track = Run((2500, 2.5), (5000, 4), (2500, 2.5));

        Assert.Equal(1250, Fastest(track, 5000)!.Value, 0.01);
        Assert.Equal(3250, Fastest(track, 10_000)!.Value, 0.01);
        Assert.Equal(250, Fastest(track, 1000)!.Value, 0.01);
    }

    [Fact]
    public void FastestS_ShorterThanTheDistance_IsNull()
    {
        var track = Run((4990, 3));

        Assert.Null(Fastest(track, 5000));
        Assert.Null(Fastest([], 1000));
    }

    // The window starts at a point and ends inside a leg of 30 m: 1,000 m at 3 m/s are 333.33 s
    [Fact]
    public void FastestS_WindowEndingInsideALeg_IsInterpolated()
    {
        var track = Track.Steady(speedMps: 3, intervalS: 10, points: 60);

        Assert.Equal(1000 / 3.0, Fastest(track, 1000)!.Value, 0.01);
    }

    // Two halves of 500 m at 4 m/s with 60 s of pause: the clock keeps running, so the kilometer takes 310 s and not 250
    [Fact]
    public void FastestS_PauseInTheMiddle_CountsItsTime()
    {
        List<TrackPoint> track =
        [
            .. Enumerable.Range(0, 11).Select(i => Track.At(i, i * 50, i * 12.5)),
            .. Enumerable.Range(0, 11).Select(i => Track.At(11 + i, 500 + (i * 50), 185 + (i * 12.5), segment: 1)),
        ];

        Assert.Equal(310, Fastest(track, 1000)!.Value, 0.01);
        Assert.Equal(125, Fastest(track, 500)!.Value, 0.01);
    }

    private static double? Fastest(IReadOnlyList<TrackPoint> track, double distanceM) =>
        BestEffortCalculator.FastestS(track, [.. TrackCleaner.Clean(track, Track.Rules).Legs.Where(l => l.IsValid)], distanceM);

    // One point every 10 m, each stretch at its own speed
    private static List<TrackPoint> Run(params (double LengthM, double SpeedMps)[] stretches)
    {
        var track = new List<TrackPoint> { Track.At(0, 0, 0) };
        var (meters, seconds) = (0.0, 0.0);
        foreach (var (length, speed) in stretches)
        {
            for (var done = 0.0; done < length; done += 10)
            {
                meters += 10;
                seconds += 10 / speed;
                track.Add(Track.At(track.Count, meters, seconds));
            }
        }

        return track;
    }
}
