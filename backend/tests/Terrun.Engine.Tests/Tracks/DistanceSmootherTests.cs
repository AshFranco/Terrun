using Terrun.Engine.Tracks;

namespace Terrun.Engine.Tests.Tracks;

// #220, RNF-01 (LLD §4.1): the official distance over a smoothed track
public sealed class DistanceSmootherTests(ITestOutputHelper output)
{
    private const double _smoothing = 0.3;

    [Fact]
    [Trait("Case", "MT-22")]
    public void Smooth_ZigzagWithAlmostConstantSpeed_MeasuresTheStraightLine()
    {
        // By hand (docs/qa/04-CASOS/MT-22.md): without speed changes the filter is the least-squares line of the points.
        // North 0, 30, 60 m and east 0, 6, 0 m at 0, 10, 20 s: north = 3 m/s × t, east = 2 m constant, so 60 m
        TrackPoint[] points = [At(0, 0, 0, 0), At(1, 30, 6, 10), At(2, 60, 0, 20)];

        Assert.Equal(2 * Math.Sqrt((30 * 30) + (6 * 6)), Distance(points, smoothing: 0), 1e-3);
        Assert.Equal(60, Distance(points, smoothing: 1e-9), 1e-2);
    }

    [Theory]
    [InlineData(1.2, 10)]
    [InlineData(1.2, 20)]
    [InlineData(2.8, 10)]
    [InlineData(2.8, 20)]
    public void Smooth_NoisyStraightKilometer_IsCloserToTheRealDistance(double speedMps, double accuracyM)
    {
        var (raw, smoothed) = (0.0, 0.0);
        const int Runs = 10;
        for (var seed = 0; seed < Runs; seed++)
        {
            var points = Noisy(seed, speedMps, accuracyM);
            raw += Distance(points, smoothing: 0) / Runs;
            smoothed += Distance(points, _smoothing) / Runs;
        }

        Assert.True(Math.Abs(smoothed - 1000) < Math.Abs(raw - 1000), $"Raw {raw:0} m, smoothed {smoothed:0} m");
        Assert.InRange(smoothed, 970, 1100);
    }

    [Fact]
    public void Smooth_CleanSteadyRun_KeepsTheDistance() =>
        Assert.Equal(5400, Distance(Track.Steady(speedMps: 3, intervalS: 10, points: 181), _smoothing), 0.5);

    [Fact]
    public void Smooth_Pause_AddsNoDistanceBetweenSegments()
    {
        TrackPoint[] points = [At(0, 0, 0, 0), At(1, 30, 0, 10), At(2, 530, 0, 610, segment: 1), At(3, 560, 0, 620, segment: 1)];

        Assert.Equal(60, Distance(points, _smoothing), 1e-2);
    }

    [Fact]
    public void Smooth_VehicleAt40KmPerHour_AddsNoDistance()
    {
        // 300 m running at 3 m/s and then 2 km in a vehicle: only the running counts, give or take the change of speed
        var points = Track.Steady(speedMps: 3, intervalS: 10, points: 11);
        points.AddRange(Enumerable.Range(1, 40).Select(i => Track.At(10 + i, 300 + (i * 50), 100 + (i * 4.5))));

        Assert.InRange(Distance(points, _smoothing), 280, 330);
    }

    [Fact]
    public void Smooth_WithoutAccuracy_KeepsTheRecordedDistance()
    {
        TrackPoint[] points = [At(0, 0, 0, 0, accuracyM: null), At(1, 30, 6, 10, accuracyM: null), At(2, 60, 0, 20, accuracyM: null)];

        Assert.Equal(Distance(points, smoothing: 0), Distance(points, _smoothing), 1e-9);
    }

    [Theory]
    [InlineData(0.1)]
    [InlineData(0.3)]
    [InlineData(1.0)]
    public void Smooth_FiveLapsOfA400MeterTrack_DoesNotCutTheCurves(double smoothing)
    {
        // The tightest route we expect: a circle of 400 m at 2.8 m/s, a point every 5 s. Clean, and then with GPS noise
        var clean = Distance(Laps(accuracyM: 5, noise: false), smoothing);
        var noisy = Enumerable.Range(0, 10).Average(seed => Distance(Laps(accuracyM: 10, noise: true, seed), smoothing));

        output.WriteLine($"smoothing {smoothing}: clean {clean:0} m, noisy {noisy:0} m of 2000");
        Assert.InRange(clean, 1900, 2010);
        Assert.InRange(noisy, 1800, 2200);
    }

    [Fact]
    public void Smooth_LegTooFastOnlyBecauseOfTheNoise_CountsButTheVerdictStillSeesItInvalid()
    {
        // On purpose (D-100): 40 m in 5 s is 28.8 km/h as recorded, and the run around it is steady at 3 m/s
        var points = Enumerable.Range(0, 21).Select(i => At(i, i * 15, 0, i * 5, accuracyM: 20)).ToList();
        points[10] = At(10, 175, 0, 50, accuracyM: 20);
        var cleaning = TrackCleaner.Clean(points, Track.Rules);

        var smoothed = DistanceSmoother.Smooth(points, cleaning.Legs, new SmoothingRules(_smoothing, Track.Rules.MaxSpeedKmh));

        Assert.Single(cleaning.Legs, l => !l.IsValid);
        Assert.True(cleaning.InvalidDistancePct > 0);
        Assert.All(smoothed, l => Assert.True(l.IsValid));
        Assert.Equal(300, smoothed.Sum(l => l.DistanceM), 5.0);
    }

    [Fact]
    public void Smooth_PointWithoutAccuracy_WeighsLikeTheTypicalPoint()
    {
        TrackPoint[] missing = [At(0, 0, 0, 0, accuracyM: 5), At(1, 30, 6, 10, accuracyM: null), At(2, 60, 0, 20, accuracyM: 5)];
        TrackPoint[] typical = [missing[0], At(1, 30, 6, 10, accuracyM: 5), missing[2]];

        Assert.Equal(Distance(typical, _smoothing), Distance(missing, _smoothing), 1e-9);
    }

    [Fact]
    public void Smooth_PerfectAccuracy_StaysFinite()
    {
        TrackPoint[] points = [At(0, 0, 0, 0, accuracyM: 0), At(1, 30, 0, 10, accuracyM: 0), At(2, 60, 0, 20, accuracyM: 0)];

        Assert.Equal(60, Distance(points, _smoothing), 1e-2);
    }

    [Fact]
    public void Smooth_SegmentOfTwoPoints_KeepsItsLength() =>
        Assert.Equal(30, Distance([At(0, 0, 0, 0), At(1, 30, 0, 10)], _smoothing), 0.1);

    [Fact]
    public void Smooth_LongGapInsideASegment_CountsTheStraightLineOnce()
    {
        // 5 min without points in the same segment (a tunnel): 300 m running, 900 m of gap, 300 m running
        var points = Enumerable.Range(0, 11).Select(i => At(i, i * 30, 0, i * 10))
            .Concat(Enumerable.Range(0, 11).Select(i => At(11 + i, 1200 + (i * 30), 0, 400 + (i * 10)))).ToList();

        Assert.Equal(1500, Distance(points, _smoothing), 1.0);
    }

    [Fact]
    public void Calculate_WithSmoothing_SplitsAndPaceMatchTheOfficialDistance()
    {
        var metrics = Calculate(Noisy(seed: 3, speedMps: 2.8, accuracyM: 20), _smoothing);

        Assert.Equal(metrics.DistanceM, metrics.Splits.Sum(s => s.DistanceM), 1e-6);
        Assert.Equal(metrics.MovingTimeS / (metrics.DistanceM / 1000), metrics.AvgPaceSPerKm!.Value, 1e-9);
    }

    private static double Distance(IReadOnlyList<TrackPoint> points, double smoothing) => Calculate(points, smoothing).DistanceM;

    private static ActivityMetrics Calculate(IReadOnlyList<TrackPoint> points, double smoothing) =>
        MetricsCalculator.Calculate(
            points,
            TrackCleaner.Clean(points, Track.Rules),
            Track.Start,
            points[^1].RecordedAt,
            new MetricsOptions(IsWalk: false, WeightKg: 70, MovingSpeedMps: Track.Rules.MovingSpeedMps, Smoothing: smoothing > 0 ? new SmoothingRules(smoothing, Track.Rules.MaxSpeedKmh) : null));

    private static TrackPoint At(int seq, double metersNorth, double metersEast, double seconds, int segment = 0, double? accuracyM = 5)
    {
        var point = Track.At(seq, metersNorth, seconds, segment, accuracyM);
        var metersPerDegree = Geo.EarthRadiusM * Math.PI / 180 * Math.Cos(Track.OriginLat * Math.PI / 180);
        return point with { Lon = Track.OriginLon + (metersEast / metersPerDegree) };
    }

    private static List<TrackPoint> Laps(double accuracyM, bool noise, int seed = 0)
    {
        const double RadiusM = 400 / (2 * Math.PI);
        var random = new Random(seed);
        double Error() => noise ? Gaussian(random, accuracyM) : 0;
        return [.. Enumerable.Range(0, 144).Select(i => (Seq: i, Angle: Math.Min(i * 14.0, 2000) / RadiusM)).Select(p =>
            At(p.Seq, (RadiusM * Math.Sin(p.Angle)) + Error(), (RadiusM * Math.Cos(p.Angle)) + Error(), p.Seq * 5, accuracyM: accuracyM))];
    }

    // Normal error of accuracy × 0.6 on each axis
    private static double Gaussian(Random random, double accuracyM) =>
        accuracyM * 0.6 * Math.Sqrt(-2 * Math.Log(1 - random.NextDouble())) * Math.Cos(2 * Math.PI * random.NextDouble());

    // 1 km straight north, one point every 5 s, each axis with a normal error of accuracy × 0.6
    private static List<TrackPoint> Noisy(int seed, double speedMps, double accuracyM)
    {
        var random = new Random(seed);
        double Error() => Gaussian(random, accuracyM);
        var count = (int)(1000 / speedMps / 5) + 1;
        return [.. Enumerable.Range(0, count).Select(i => At(i, (i * 5 * speedMps) + Error(), Error(), i * 5, accuracyM: accuracyM))];
    }
}
