namespace Terrun.Engine.Tracks;

// MT-16 (CTZ-75): the fastest stretch of a given distance inside an activity. The distance comes from the valid legs, as
// in the official metrics, but the time is the clock between the two ends: a pause or a leg left out for being too fast
// adds its seconds and no meters, so resting between intervals never makes a record.
// The fastest stretch always starts or ends at a recorded point, so only those are tried; the other end is interpolated
public static class BestEffortCalculator
{
    // Rounding of the summed legs must not leave a 5 km run at 4,999.9999999 m
    private const double _epsilonM = 1e-6;

    // Seconds of the fastest stretch, or null when the activity is shorter than the distance
    public static double? FastestS(IReadOnlyList<TrackPoint> points, IReadOnlyList<TrackLeg> validLegs, double distanceM)
    {
        var marks = Marks(points, validLegs);
        if (distanceM <= 0 || marks.Count == 0 || marks[^1].DistanceM < distanceM - _epsilonM)
        {
            return null;
        }

        var total = marks[^1].DistanceM;
        var best = double.PositiveInfinity;
        foreach (var mark in marks)
        {
            if (mark.DistanceM + distanceM <= total + _epsilonM)
            {
                best = Math.Min(best, EarliestAt(marks, Math.Min(mark.DistanceM + distanceM, total)) - LatestAt(marks, mark.DistanceM));
            }

            if (mark.DistanceM - distanceM >= -_epsilonM)
            {
                best = Math.Min(best, EarliestAt(marks, mark.DistanceM) - LatestAt(marks, Math.Max(mark.DistanceM - distanceM, 0)));
            }
        }

        return best;
    }

    // Both ends of every valid leg: meters covered and clock. Neither ever goes back
    private static List<Mark> Marks(IReadOnlyList<TrackPoint> points, IReadOnlyList<TrackLeg> validLegs)
    {
        var clock = points.ToDictionary(p => p.Seq, p => p.RecordedAt);
        var marks = new List<Mark>(validLegs.Count * 2);
        var covered = 0.0;
        foreach (var leg in validLegs)
        {
            marks.Add(new Mark(covered, Seconds(clock[leg.FromSeq])));
            covered += leg.DistanceM;
            marks.Add(new Mark(covered, Seconds(clock[leg.ToSeq])));
        }

        return marks;

        double Seconds(DateTimeOffset at) => (at - points[0].RecordedAt).TotalSeconds;
    }

    // The moment the runner reached a distance, before any pause there
    private static double EarliestAt(List<Mark> marks, double distanceM)
    {
        var i = FirstIndex(marks, m => m.DistanceM >= distanceM);
        return i == 0 ? marks[0].Seconds : Between(marks[i - 1], marks[i], distanceM);
    }

    // The moment the runner left a distance behind, after any pause there
    private static double LatestAt(List<Mark> marks, double distanceM)
    {
        var next = FirstIndex(marks, m => m.DistanceM > distanceM);
        return next == marks.Count ? marks[^1].Seconds
            : next == 0 ? marks[0].Seconds
            : Between(marks[next - 1], marks[next], distanceM);
    }

    private static double Between(Mark from, Mark to, double distanceM) =>
        to.DistanceM > from.DistanceM
            ? from.Seconds + ((to.Seconds - from.Seconds) * (distanceM - from.DistanceM) / (to.DistanceM - from.DistanceM))
            : to.Seconds;

    // Binary search: a marathon has thousands of points and every one of them is tried
    private static int FirstIndex(List<Mark> marks, Func<Mark, bool> matches)
    {
        var (low, high) = (0, marks.Count);
        while (low < high)
        {
            var middle = (low + high) / 2;
            if (matches(marks[middle]))
            {
                high = middle;
            }
            else
            {
                low = middle + 1;
            }
        }

        return low;
    }

    private readonly record struct Mark(double DistanceM, double Seconds);
}
