using Terrun.Engine.Tracks;

namespace Terrun.Engine.Tests.Tracks;

// #220, RNF-01 (LLD §4.1): the official distance over a smoothed track
public sealed class DistanceSmootherTests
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

    // 1 km straight north, one point every 5 s, each axis with a normal error of accuracy × 0.6
    private static List<TrackPoint> Noisy(int seed, double speedMps, double accuracyM)
    {
        var random = new Random(seed);
        double Error() => accuracyM * 0.6 * Math.Sqrt(-2 * Math.Log(1 - random.NextDouble())) * Math.Cos(2 * Math.PI * random.NextDouble());
        var count = (int)(1000 / speedMps / 5) + 1;
        return [.. Enumerable.Range(0, count).Select(i => At(i, (i * 5 * speedMps) + Error(), Error(), i * 5, accuracyM: accuracyM))];
    }
}
