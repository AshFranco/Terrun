namespace Terrun.Engine.Tracks;

// AccelerationNoise (m²/s³) is how much the runner may change speed: lower smooths more
public sealed record SmoothingRules(double AccelerationNoise, double MaxSpeedKmh);

// LLD §4.1 step 2 (#220, RNF-01): GPS noise makes the track zigzag, and adding up the raw legs counts that zigzag as
// distance. This measures the legs over a smoothed track instead: a Kalman filter at constant velocity followed by
// a backwards (Rauch-Tung-Striebel) pass, each point weighing according to its accuracy. Only the length of the legs
// changes: the cleaning, the anti-cheat verdict and the territory keep using the recorded points.
// The speed limit applies to the smoothed legs: with a weak signal the noise alone makes recorded legs look faster than a
// runner, and leaving them out would lose real distance, while a vehicle is still too fast once smoothed
public static class DistanceSmoother
{
    private const double _kmhPerMps = 3.6;

    // Variance of the unknown starting speed, in (m/s)²: so large that the speed comes only from the points
    private const double _unknownSpeedVariance = 1e4;

    // A phone that reports a perfect accuracy must not make the filter divide by zero
    private const double _minAccuracyM = 1;

    public static IReadOnlyList<TrackLeg> Smooth(IReadOnlyList<TrackPoint> points, IReadOnlyList<TrackLeg> legs, SmoothingRules rules)
    {
        if (legs.Count == 0)
        {
            return legs;
        }

        var bySeq = points.ToDictionary(p => p.Seq);
        return [.. legs.GroupBy(l => l.Segment)
            .OrderBy(segment => segment.Key)
            .SelectMany(segment => SmoothSegment([.. segment], bySeq, rules.AccelerationNoise))
            .Select(leg => leg with { IsValid = leg.SpeedMps * _kmhPerMps <= rules.MaxSpeedKmh })];
    }

    // The legs of a segment are consecutive (TrackCleaner), and a pause starts a new one: nothing is smoothed across it
    private static IEnumerable<TrackLeg> SmoothSegment(List<TrackLeg> legs, Dictionary<int, TrackPoint> bySeq, double accelerationNoise)
    {
        TrackPoint[] track = [bySeq[legs[0].FromSeq], .. legs.Select(l => bySeq[l.ToSeq])];
        var known = track.Where(p => p.AccuracyM is not null).Select(p => p.AccuracyM!.Value).Order().ToList();
        if (known.Count == 0)
        {
            return legs;
        }

        // A point without accuracy weighs like the typical point of its segment
        var typical = known[known.Count / 2];
        var variances = track.Select(p => Math.Pow(Math.Max(p.AccuracyM ?? typical, _minAccuracyM), 2)).ToArray();
        var seconds = track.Select(p => (p.RecordedAt - track[0].RecordedAt).TotalSeconds).ToArray();
        var projection = new LocalProjection(track[0].Lat, track[0].Lon);
        var meters = track.Select(p => projection.ToMeters(new GeoPoint(p.Lat, p.Lon))).ToArray();

        var x = SmoothAxis([.. meters.Select(m => m.X)], seconds, variances, accelerationNoise);
        var y = SmoothAxis([.. meters.Select(m => m.Y)], seconds, variances, accelerationNoise);
        return legs.Select((leg, i) => leg with { DistanceM = Math.Sqrt(Math.Pow(x[i + 1] - x[i], 2) + Math.Pow(y[i + 1] - y[i], 2)) });
    }

    // Both axes are independent, so each one is a filter of two numbers: position and speed
    private static double[] SmoothAxis(double[] measured, double[] seconds, double[] variances, double accelerationNoise)
    {
        var predicted = new State[measured.Length];
        var filtered = new State[measured.Length];
        filtered[0] = predicted[0] = new State(measured[0], 0, variances[0], 0, _unknownSpeedVariance);
        for (var i = 1; i < measured.Length; i++)
        {
            predicted[i] = filtered[i - 1].Predict(seconds[i] - seconds[i - 1], accelerationNoise);
            filtered[i] = predicted[i].Correct(measured[i], variances[i]);
        }

        var smoothed = new double[measured.Length];
        var next = filtered[^1];
        smoothed[^1] = next.Position;
        for (var i = measured.Length - 2; i >= 0; i--)
        {
            next = filtered[i].Smooth(predicted[i + 1], next, seconds[i + 1] - seconds[i]);
            smoothed[i] = next.Position;
        }

        return smoothed;
    }

    // Position (m), speed (m/s) and their covariance matrix [[Ppp, Ppv], [Ppv, Pvv]]
    private readonly record struct State(double Position, double Speed, double Ppp, double Ppv, double Pvv)
    {
        public State Predict(double dt, double noise) => new(
            Position + (Speed * dt),
            Speed,
            Ppp + (2 * dt * Ppv) + (dt * dt * Pvv) + (noise * dt * dt * dt / 3),
            Ppv + (dt * Pvv) + (noise * dt * dt / 2),
            Pvv + (noise * dt));

        public State Correct(double measured, double variance)
        {
            var (gainPosition, gainSpeed) = (Ppp / (Ppp + variance), Ppv / (Ppp + variance));
            var error = measured - Position;
            return new State(
                Position + (gainPosition * error),
                Speed + (gainSpeed * error),
                (1 - gainPosition) * Ppp,
                (1 - gainPosition) * Ppv,
                Pvv - (gainSpeed * Ppv));
        }

        // G = P Fᵀ Pnext⁻¹; only the means are needed to measure distance, so the smoothed covariance is not computed
        public State Smooth(State predictedNext, State smoothedNext, double dt)
        {
            var (a, b, c, d) = (Ppp + (dt * Ppv), Ppv, Ppv + (dt * Pvv), Pvv);
            var determinant = (predictedNext.Ppp * predictedNext.Pvv) - (predictedNext.Ppv * predictedNext.Ppv);
            var (g11, g12) = (((a * predictedNext.Pvv) - (b * predictedNext.Ppv)) / determinant, ((b * predictedNext.Ppp) - (a * predictedNext.Ppv)) / determinant);
            var (g21, g22) = (((c * predictedNext.Pvv) - (d * predictedNext.Ppv)) / determinant, ((d * predictedNext.Ppp) - (c * predictedNext.Ppv)) / determinant);
            var (dPosition, dSpeed) = (smoothedNext.Position - predictedNext.Position, smoothedNext.Speed - predictedNext.Speed);
            return this with
            {
                Position = Position + (g11 * dPosition) + (g12 * dSpeed),
                Speed = Speed + (g21 * dPosition) + (g22 * dSpeed),
            };
        }
    }
}
