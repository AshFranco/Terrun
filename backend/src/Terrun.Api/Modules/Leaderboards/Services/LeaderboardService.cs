using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Leaderboards.Contracts;
using Terrun.Domain.Activities;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Domain.Leaderboards;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Leaderboards.Services;

// LLD §3.3 and §4.4 (M9, RF-27, CTZ-42, D-78): the live rankings and the closed ones. Only active runners with something
// in the ranking appear; a tie shares the rank (1, 1, 3). The values are added up in the database and ranked here, which
// fits the size of the MVP (one city, hundreds of runners)
public sealed class LeaderboardService(TerrunDbContext db, TimeProvider clock)
{
    public async Task<LeaderboardResponse> LiveAsync(Guid userId, LeaderboardQuery query, CancellationToken cancellationToken)
    {
        var metric = LeaderboardValues.Metric(query.Metric);
        var range = LeaderboardValues.Range(query.Period);
        var scope = LeaderboardValues.Scope(query.Scope);
        await EnsureNeighborhoodAsync(scope, query.Ref, cancellationToken);

        DateTimeOffset? from = null;
        DateTimeOffset? to = null;
        if (range != LeaderboardRange.All)
        {
            var period = range == LeaderboardRange.Week ? LeaderboardPeriod.Week : LeaderboardPeriod.Month;
            var start = LeaderboardPeriods.Current(period, clock.GetUtcNow());
            (from, to) = (LeaderboardPeriods.At(start), LeaderboardPeriods.At(LeaderboardPeriods.Next(period, start)));
        }

        var ranked = await RankAsync(metric, scope, query.Ref, from, to, cancellationToken);
        var me = ranked.FirstOrDefault(r => r.UserId == userId);
        var top = ranked.Take(query.Limit).ToList();
        var handles = await HandlesAsync(top.Select(r => r.UserId), cancellationToken);

        return new LeaderboardResponse(
            metric, range, scope, query.Ref, from, to,
            [.. top.Select(r => new LeaderboardEntry(r.Rank, new LeaderboardRunner(r.UserId, handles[r.UserId]), r.Value))],
            me is null ? null : new LeaderboardPosition(me.Rank, me.Value));
    }

    public async Task<LeaderboardResponse> HistoryAsync(Guid userId, LeaderboardHistoryQuery query, CancellationToken cancellationToken)
    {
        var metric = LeaderboardValues.Metric(query.Metric);
        var range = LeaderboardValues.Range(query.Period);
        var scope = LeaderboardValues.Scope(query.Scope);
        var period = range == LeaderboardRange.Week ? LeaderboardPeriod.Week : LeaderboardPeriod.Month;
        var start = query.Start!.Value;
        if (LeaderboardPeriods.Next(period, start) > LeaderboardPeriods.Current(period, clock.GetUtcNow()))
        {
            throw new FieldValidationException("start", "The period has not closed yet; its ranking is the live one.");
        }

        await EnsureNeighborhoodAsync(scope, query.Ref, cancellationToken);
        var rows = db.LeaderboardSnapshots.AsNoTracking()
            .Where(s => s.Period == period && s.PeriodStart == start && s.Metric == metric && s.Scope == scope && s.ScopeRef == query.Ref)
            .Where(s => db.Users.Any(u => u.Id == s.UserId && u.Status == UserStatus.Active));
        var top = await (
            from row in rows
            join profile in db.Profiles on row.UserId equals profile.UserId
            orderby row.Rank, profile.Handle
            select new LeaderboardEntry(row.Rank, new LeaderboardRunner(row.UserId, profile.Handle), row.Value))
            .Take(query.Limit)
            .ToListAsync(cancellationToken);
        var me = await rows.Where(s => s.UserId == userId).Select(s => new LeaderboardPosition(s.Rank, s.Value)).SingleOrDefaultAsync(cancellationToken);

        return new LeaderboardResponse(
            metric, range, scope, query.Ref, LeaderboardPeriods.At(start), LeaderboardPeriods.At(LeaderboardPeriods.Next(period, start)), top, me);
    }

    // LeaderboardSnapshotJob: saves the last closed week and month that are not saved yet, every metric globally and the
    // territory ones per neighborhood. Safe to repeat: a saved period is skipped and the unique index guards the rest
    public async Task<int> SnapshotClosedPeriodsAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var neighborhoods = await db.Neighborhoods.AsNoTracking().OrderBy(n => n.Id).Select(n => n.Id).ToListAsync(cancellationToken);
        var saved = 0;
        foreach (var period in new[] { LeaderboardPeriod.Week, LeaderboardPeriod.Month })
        {
            var start = LeaderboardPeriods.LastClosed(period, now);
            if (await db.LeaderboardSnapshots.AnyAsync(s => s.Period == period && s.PeriodStart == start, cancellationToken))
            {
                continue;
            }

            var (from, to) = (LeaderboardPeriods.At(start), LeaderboardPeriods.At(LeaderboardPeriods.Next(period, start)));
            var rankings = Enum.GetValues<LeaderboardMetric>().Select(metric => (metric, LeaderboardScope.Global, (Guid?)null))
                .Concat(neighborhoods.SelectMany(id => LeaderboardValues.NeighborhoodMetrics.Select(metric => (metric, LeaderboardScope.Neighborhood, (Guid?)id))));
            foreach (var (metric, scope, scopeRef) in rankings)
            {
                var ranked = await RankAsync(metric, scope, scopeRef, from, to, cancellationToken);
                db.LeaderboardSnapshots.AddRange(ranked.Select(r => new LeaderboardSnapshot
                {
                    Period = period,
                    PeriodStart = start,
                    Metric = metric,
                    Scope = scope,
                    ScopeRef = scopeRef,
                    UserId = r.UserId,
                    Rank = r.Rank,
                    Value = r.Value,
                }));
                saved += ranked.Count;
            }

            await db.SaveChangesAsync(cancellationToken);
        }

        return saved;
    }

    // What each runner has in the ranking. zones_owned is always the territory of now (a closed period keeps the value
    // it had when it was saved); the rest add up what happened inside the period: conquests by when they happened, runs by
    // when they started, XP by when it was granted
    private async Task<List<RankedValue>> RankAsync(
        LeaderboardMetric metric, LeaderboardScope scope, Guid? neighborhoodId, DateTimeOffset? from, DateTimeOffset? to, CancellationToken cancellationToken)
    {
        var values = await Values(metric, scope == LeaderboardScope.Neighborhood ? neighborhoodId : null, from, to)
            .Where(v => v.Value > 0 && db.Users.Any(u => u.Id == v.UserId && u.Status == UserStatus.Active))
            .ToListAsync(cancellationToken);
        var ordered = values.OrderByDescending(v => v.Value).ThenBy(v => v.UserId).ToList();
        var ranked = new List<RankedValue>(ordered.Count);
        for (var i = 0; i < ordered.Count; i++)
        {
            var rank = i > 0 && ordered[i].Value == ordered[i - 1].Value ? ranked[i - 1].Rank : i + 1;
            ranked.Add(new RankedValue(ordered[i].UserId, rank, ordered[i].Value));
        }

        return ranked;
    }

    private IQueryable<UserValue> Values(LeaderboardMetric metric, Guid? neighborhoodId, DateTimeOffset? from, DateTimeOffset? to)
    {
        var zones = db.Zones.Where(z => z.NeighborhoodId == neighborhoodId).Select(z => z.H3);
        switch (metric)
        {
            case LeaderboardMetric.ZonesOwned:
                var owned = db.ZoneOwnerships.Where(o => o.OwnerId != null);
                owned = neighborhoodId is null ? owned : owned.Where(o => zones.Contains(o.ZoneH3));
                return owned.GroupBy(o => o.OwnerId!.Value).Select(g => new UserValue { UserId = g.Key, Value = g.Count() });
            case LeaderboardMetric.ZonesConquered:
                var conquests = db.Conquests.AsQueryable();
                conquests = neighborhoodId is null ? conquests : conquests.Where(c => zones.Contains(c.ZoneH3));
                conquests = from is null ? conquests : conquests.Where(c => c.ConqueredAt >= from && c.ConqueredAt < to);
                return conquests.GroupBy(c => c.UserId).Select(g => new UserValue { UserId = g.Key, Value = g.Count() });
            case LeaderboardMetric.DistanceM:
                var activities = db.Activities.Where(a => a.Status == ActivityStatus.Processed);
                activities = from is null ? activities : activities.Where(a => a.StartedAt >= from && a.StartedAt < to);
                return activities.GroupBy(a => a.UserId).Select(g => new UserValue { UserId = g.Key, Value = g.Sum(a => a.DistanceM ?? 0) });
            default:
                var grants = db.XpTransactions.AsQueryable();
                grants = from is null ? grants : grants.Where(t => t.CreatedAt >= from && t.CreatedAt < to);
                return grants.GroupBy(t => t.UserId).Select(g => new UserValue { UserId = g.Key, Value = g.Sum(t => t.Amount) });
        }
    }

    private async Task<Dictionary<Guid, string>> HandlesAsync(IEnumerable<Guid> userIds, CancellationToken cancellationToken)
    {
        var ids = userIds.ToList();
        return await db.Profiles.AsNoTracking().Where(p => ids.Contains(p.UserId)).ToDictionaryAsync(p => p.UserId, p => p.Handle, cancellationToken);
    }

    private async Task EnsureNeighborhoodAsync(LeaderboardScope scope, Guid? neighborhoodId, CancellationToken cancellationToken)
    {
        if (scope == LeaderboardScope.Neighborhood && !await db.Neighborhoods.AnyAsync(n => n.Id == neighborhoodId, cancellationToken))
        {
            throw new NotFoundException("The neighborhood does not exist.");
        }
    }

    private sealed class UserValue
    {
        public Guid UserId { get; init; }

        public decimal Value { get; init; }
    }

    private sealed record RankedValue(Guid UserId, int Rank, decimal Value);
}

// The text values of the query and what each scope allows
public static class LeaderboardValues
{
    public static readonly IReadOnlyDictionary<string, LeaderboardMetric> Metrics = new Dictionary<string, LeaderboardMetric>
    {
        ["zones_owned"] = LeaderboardMetric.ZonesOwned,
        ["zones_conquered"] = LeaderboardMetric.ZonesConquered,
        ["distance_m"] = LeaderboardMetric.DistanceM,
        ["xp"] = LeaderboardMetric.Xp,
    };

    public static readonly IReadOnlyDictionary<string, LeaderboardRange> Ranges = new Dictionary<string, LeaderboardRange>
    {
        ["week"] = LeaderboardRange.Week,
        ["month"] = LeaderboardRange.Month,
        ["all"] = LeaderboardRange.All,
    };

    public static readonly IReadOnlyDictionary<string, LeaderboardScope> Scopes = new Dictionary<string, LeaderboardScope>
    {
        ["global"] = LeaderboardScope.Global,
        ["neighborhood"] = LeaderboardScope.Neighborhood,
    };

    // A run is not split by neighborhood, so a neighborhood ranks only its territory
    public static readonly IReadOnlyList<LeaderboardMetric> NeighborhoodMetrics = [LeaderboardMetric.ZonesOwned, LeaderboardMetric.ZonesConquered];

    public static LeaderboardMetric Metric(string value) => Metrics[value];

    public static LeaderboardRange Range(string value) => Ranges[value];

    public static LeaderboardScope Scope(string value) => Scopes[value];
}
