namespace Terrun.Engine.Tracks;

// Without Smoothing the distance is measured over the recorded track as it is
public sealed record MetricsOptions(bool IsWalk, double WeightKg, double MovingSpeedMps, SmoothingRules? Smoothing = null);

public sealed record ActivityMetrics(
    double ElapsedTimeS,
    double MovingTimeS,
    double DistanceM,
    double? AvgPaceSPerKm,
    double MaxSpeedMps,
    double ElevationGainM,
    double ElevationLossM,
    double Calories,
    IReadOnlyList<SplitResult> Splits,
    IReadOnlyList<GeoPoint> Route);

// LLD §4.1 step 2 (CTZ-31b): the official metrics, computed only over what the cleaning kept and the valid legs.
// With smoothing, distance, moving time, pace, speed, calories and splits all come from the same smoothed legs
public static class MetricsCalculator
{
    private const double _kmhPerMps = 3.6;
    private const double _secondsPerHour = 3600;

    public static ActivityMetrics Calculate(
        IReadOnlyList<TrackPoint> points, CleaningResult cleaning, DateTimeOffset startedAt, DateTimeOffset endedAt, MetricsOptions options)
    {
        var discarded = cleaning.Discarded.Select(d => d.Seq).ToHashSet();
        var kept = points.Where(p => !discarded.Contains(p.Seq)).OrderBy(p => p.Seq).ToList();
        var validLegs = ValidLegs(points, cleaning, options);
        var distanceM = validLegs.Sum(l => l.DistanceM);
        var movingTimeS = validLegs.Where(l => l.SpeedMps >= options.MovingSpeedMps).Sum(l => l.DurationS);
        var smoothed = ElevationProfile.Smooth(kept);
        var (gain, loss) = ElevationProfile.GainAndLoss(kept, smoothed);

        return new ActivityMetrics(
            ElapsedTimeS: (endedAt - startedAt).TotalSeconds,
            MovingTimeS: movingTimeS,
            DistanceM: distanceM,
            AvgPaceSPerKm: distanceM > 0 ? movingTimeS / (distanceM / 1000) : null,
            MaxSpeedMps: validLegs.Count > 0 ? validLegs.Max(l => l.SpeedMps) : 0,
            ElevationGainM: gain,
            ElevationLossM: loss,
            Calories: Calories(validLegs, options),
            Splits: SplitCalculator.Calculate(validLegs, smoothed),
            Route: Route(kept));
    }

    // The legs every official figure is measured on, also the personal records (MT-16)
    public static IReadOnlyList<TrackLeg> ValidLegs(IReadOnlyList<TrackPoint> points, CleaningResult cleaning, MetricsOptions options)
    {
        var legs = options.Smoothing is { } rules ? DistanceSmoother.Smooth(points, cleaning.Legs, rules) : cleaning.Legs;
        return [.. legs.Where(l => l.IsValid)];
    }

    // calories = Σ MET(leg speed) × weightKg × leg hours, only while moving
    private static double Calories(IEnumerable<TrackLeg> validLegs, MetricsOptions options) =>
        validLegs
            .Where(l => l.SpeedMps >= options.MovingSpeedMps)
            .Sum(l => MetTable.MetFor(l.SpeedMps * _kmhPerMps, options.IsWalk) * options.WeightKg * (l.DurationS / _secondsPerHour));

    // Each segment is simplified on its own and the segments are joined in order (D-37)
    private static IReadOnlyList<GeoPoint> Route(IReadOnlyList<TrackPoint> kept) =>
        [.. kept.GroupBy(p => p.Segment)
            .OrderBy(g => g.Key)
            .SelectMany(segment => RouteSimplifier.Simplify([.. segment.Select(p => new GeoPoint(p.Lat, p.Lon))]))];
}
