using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Api.Modules.Activities.Processing;
using Terrun.Domain.Activities;
using Terrun.Engine.Tracks;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Activities.Services;

// CTZ-75 (LLD §2.3, MT-16): the current record of each type, over the processed activities of any type. The callers hold
// the runner's lock and own the transaction
public sealed class PersonalRecordService(TerrunDbContext db, ProcessingSettings processing)
{
    // Meters of each distance record; the longest activity has none
    private static readonly Dictionary<RecordType, double> _distances = new()
    {
        [RecordType.Km1] = 1_000,
        [RecordType.Km5] = 5_000,
        [RecordType.Km10] = 10_000,
        [RecordType.HalfMarathon] = 21_097.5,
        [RecordType.Marathon] = 42_195,
    };

    public async Task<IReadOnlyList<PersonalRecordResponse>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var records = await db.PersonalRecords.AsNoTracking().Where(r => r.UserId == userId).ToListAsync(cancellationToken);
        return [.. records.OrderBy(r => r.Type).Select(r => new PersonalRecordResponse(
            r.Type,
            r.Type == RecordType.Longest ? null : r.Value,
            r.Type == RecordType.Longest ? r.Value : null,
            r.ActivityId,
            r.AchievedAt))];
    }

    // Processing: the activity takes the records it beats; a tie keeps the older one. A runner without any record may have
    // activities from before records existed, so the first time all of them are read
    public async Task ApplyAsync(ActivityProcessingContext context, CancellationToken cancellationToken)
    {
        var activity = context.Activity;
        if (!await db.PersonalRecords.AnyAsync(r => r.UserId == activity.UserId, cancellationToken))
        {
            await RecalculateAsync(activity.UserId, Enum.GetValues<RecordType>(), cancellationToken);
        }

        var current = await db.PersonalRecords.Where(r => r.UserId == activity.UserId).ToDictionaryAsync(r => r.Type, cancellationToken);
        var (options, _) = await processing.MetricsOptionsAsync(activity, cancellationToken);
        var legs = MetricsCalculator.ValidLegs(context.Points, context.Cleaning!, options);
        foreach (var (type, value) in Efforts(activity, context.Points, legs, Enum.GetValues<RecordType>()))
        {
            Offer(current, activity, type, value);
        }
    }

    // Deleting an activity took these records with it: look for the best of what is left
    public async Task RecalculateAsync(Guid userId, IReadOnlyCollection<RecordType> types, CancellationToken cancellationToken)
    {
        if (types.Count == 0)
        {
            return;
        }

        var shortest = (decimal)types.Min(t => _distances.GetValueOrDefault(t));
        var activities = await db.Activities.AsNoTracking()
            .Where(a => a.UserId == userId && a.Status == ActivityStatus.Processed && a.DistanceM > 0 && a.DistanceM >= shortest)
            .OrderBy(a => a.EndedAt)
            .ToListAsync(cancellationToken);
        var best = await db.PersonalRecords.Where(r => r.UserId == userId && types.Contains(r.Type)).ToDictionaryAsync(r => r.Type, cancellationToken);
        var rules = await processing.CleaningRulesAsync(cancellationToken);
        foreach (var activity in activities)
        {
            // Without a distance record to look for, the stored distance is enough and the points are not read
            var needsPoints = types.Any(t => _distances.TryGetValue(t, out var meters) && activity.DistanceM >= (decimal)meters);
            List<TrackPoint> points = [];
            IReadOnlyList<TrackLeg> legs = [];
            if (needsPoints)
            {
                points = await processing.PointsAsync(activity.Id, cancellationToken);
                var (options, _) = await processing.MetricsOptionsAsync(activity, cancellationToken);
                legs = MetricsCalculator.ValidLegs(points, TrackCleaner.Clean(points, rules), options);
            }

            foreach (var (type, value) in Efforts(activity, points, legs, types))
            {
                Offer(best, activity, type, value);
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static IEnumerable<(RecordType Type, decimal Value)> Efforts(
        Activity activity, IReadOnlyList<TrackPoint> points, IReadOnlyList<TrackLeg> legs, IReadOnlyCollection<RecordType> types)
    {
        foreach (var type in types)
        {
            if (!_distances.TryGetValue(type, out var meters))
            {
                if (activity.DistanceM is > 0)
                {
                    yield return (type, activity.DistanceM.Value);
                }
            }
            else if (BestEffortCalculator.FastestS(points, legs, meters) is { } seconds)
            {
                yield return (type, Math.Round((decimal)seconds, 2));
            }
        }
    }

    private void Offer(Dictionary<RecordType, PersonalRecord> records, Activity activity, RecordType type, decimal value)
    {
        if (!records.TryGetValue(type, out var record))
        {
            record = new PersonalRecord { Id = Guid.CreateVersion7(), UserId = activity.UserId, Type = type };
            records[type] = record;
            db.PersonalRecords.Add(record);
        }
        else if (type == RecordType.Longest ? value <= record.Value : value >= record.Value)
        {
            return;
        }

        (record.Value, record.ActivityId, record.AchievedAt) = (value, activity.Id, activity.EndedAt);
    }
}
