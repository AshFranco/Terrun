using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Services;
using Terrun.Api.Modules.Feed.Contracts;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Domain.Activities;
using Terrun.Domain.Common;
using Terrun.Domain.Territory;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Feed.Services;

// LLD §3.2 (M6, RF-09, CTZ-61, D-46): the community feed while "follow" does not exist (P2). It shows the runner's own
// processed activities, the processed public activities of runners whose profile is not private, and every conquest,
// dominion gained and steal (the territory is public, §7.2). Routes of others never include the first and last
// privacy.route_trim_m meters (RouteView). Newest first, with a keyset cursor over (time, item id)
public sealed class FeedService(TerrunDbContext db, SystemSettingsReader settings)
{
    private const string _activityKind = "activity";
    private const string _conquestKind = "conquest";
    private const string _eventKind = "event";

    public async Task<FeedPage> PageAsync(Guid viewerId, FeedQuery query, CancellationToken cancellationToken)
    {
        FeedCursor? cursor = query.Cursor is not null && FeedCursor.TryParse(query.Cursor, out var parsed) ? parsed : null;
        var take = query.Limit + 1;
        var trimM = await settings.GetAsync<int>(SystemSettingsReader.PrivacyRouteTrimM, cancellationToken);

        var candidates = new List<FeedItem>();
        candidates.AddRange(await ActivitiesAsync(viewerId, cursor, take, trimM, cancellationToken));
        candidates.AddRange(await ConquestsAsync(cursor, take, cancellationToken));
        candidates.AddRange(await ZoneEventsAsync(cursor, take, cancellationToken));

        var ordered = candidates
            .Where(i => cursor is not { } c || IsAfter(i, c))
            .OrderByDescending(i => i.OccurredAt)
            .ThenByDescending(i => i.Id, StringComparer.Ordinal)
            .Take(take)
            .ToList();
        var hasMore = ordered.Count > query.Limit;
        var items = hasMore ? ordered[..query.Limit] : ordered;
        return new FeedPage(items, hasMore ? new FeedCursor(items[^1].OccurredAt, items[^1].Id).Encode() : null);
    }

    // Each source returns everything at the cursor's instant (ties are few: the conquests of one activity share it) plus
    // the next `take` before it; the exact cut by item id is made in memory
    private async Task<List<FeedItem>> ActivitiesAsync(Guid viewerId, FeedCursor? cursor, int take, int trimM, CancellationToken cancellationToken)
    {
        var visible = db.Activities.AsNoTracking()
            .Where(a => a.Status == ActivityStatus.Processed)
            .Where(a => a.UserId == viewerId
                || (a.Visibility == Visibility.Public && !db.Profiles.Any(p => p.UserId == a.UserId && p.IsPrivate)));
        var rows = await Window(visible, a => a.EndedAt, a => a.Id, cursor, take)
            .Join(db.Profiles, a => a.UserId, p => p.UserId, (a, p) => new
            {
                a.Id,
                a.UserId,
                p.Handle,
                a.EndedAt,
                a.Type,
                a.Title,
                a.DistanceM,
                a.MovingTimeS,
                a.AvgPaceSPerKm,
                a.NewZones,
                a.XpEarned,
                a.Route,
            })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(a => new FeedItem(
            $"{_activityKind}:{a.Id:N}",
            FeedItemKind.Activity,
            a.EndedAt,
            new FeedRunner(a.UserId, a.Handle),
            new FeedActivity(a.Id, a.Type, a.Title, a.DistanceM, a.MovingTimeS, a.AvgPaceSPerKm, a.NewZones, a.XpEarned,
                RouteView.For(a.Route, a.UserId == viewerId, trimM)),
            Zone: null,
            PreviousOwner: null))];
    }

    private async Task<List<FeedItem>> ConquestsAsync(FeedCursor? cursor, int take, CancellationToken cancellationToken)
    {
        var rows = await Window(db.Conquests.AsNoTracking(), c => c.ConqueredAt, c => c.Id, cursor, take)
            .Join(db.Profiles, c => c.UserId, p => p.UserId, (c, p) => new { c.Id, c.UserId, p.Handle, c.ZoneH3, c.ConqueredAt })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(c => new FeedItem(
            $"{_conquestKind}:{c.Id:N}",
            FeedItemKind.Conquest,
            c.ConqueredAt,
            new FeedRunner(c.UserId, c.Handle),
            Activity: null,
            Zone(c.ZoneH3),
            PreviousOwner: null))];
    }

    private async Task<List<FeedItem>> ZoneEventsAsync(FeedCursor? cursor, int take, CancellationToken cancellationToken)
    {
        var events = db.ZoneEvents.AsNoTracking()
            .Where(e => e.UserId != null && (e.Type == ZoneEventType.OwnershipGained || e.Type == ZoneEventType.Stolen));
        var rows = await (
            from e in Window(events, e => e.OccurredAt, e => e.Id, cursor, take)
            join runner in db.Profiles on e.UserId equals runner.UserId
            join previous in db.Profiles on e.PreviousOwnerId equals previous.UserId into previousOwners
            from previous in previousOwners.DefaultIfEmpty()
            select new
            {
                e.Id,
                e.Type,
                e.ZoneH3,
                e.OccurredAt,
                RunnerId = runner.UserId,
                runner.Handle,
                PreviousId = previous == null ? (Guid?)null : previous.UserId,
                PreviousHandle = previous == null ? null : previous.Handle,
            })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(e => new FeedItem(
            $"{_eventKind}:{e.Id:D20}",
            e.Type == ZoneEventType.Stolen ? FeedItemKind.ZoneStolen : FeedItemKind.OwnershipGained,
            e.OccurredAt,
            new FeedRunner(e.RunnerId, e.Handle),
            Activity: null,
            Zone(e.ZoneH3),
            e.Type == ZoneEventType.Stolen && e.PreviousId is { } id ? new FeedRunner(id, e.PreviousHandle!) : null))];
    }

    // The rows at the cursor's instant and the `take` before it (or the newest `take` without a cursor). The SQL order is
    // the same as the item order in memory (time, then id, both descending): uuid ordering in PostgreSQL is the order of
    // their hexadecimal ("N"), and event ids are zero-padded, so a tie at the boundary never drops the wrong row
    private static IQueryable<T> Window<T, TKey>(
        IQueryable<T> source,
        Expression<Func<T, DateTimeOffset>> time,
        Expression<Func<T, TKey>> id,
        FeedCursor? cursor,
        int take)
    {
        if (cursor is not { } c)
        {
            return source.OrderByDescending(time).ThenByDescending(id).Take(take);
        }

        var parameter = time.Parameters[0];
        var at = Expression.Constant(c.OccurredAt);
        var equal = Expression.Lambda<Func<T, bool>>(Expression.Equal(time.Body, at), parameter);
        var before = Expression.Lambda<Func<T, bool>>(Expression.LessThan(time.Body, at), parameter);
        return source.Where(equal).Concat(source.Where(before).OrderByDescending(time).ThenByDescending(id).Take(take));
    }

    private static bool IsAfter(FeedItem item, FeedCursor cursor) =>
        item.OccurredAt < cursor.OccurredAt
        || (item.OccurredAt == cursor.OccurredAt && string.CompareOrdinal(item.Id, cursor.ItemId) < 0);

    private static FeedZone Zone(long h3)
    {
        var center = H3Grid.ZoneCenter(h3);
        return new FeedZone(H3Grid.ToHex(h3), [center.Lon, center.Lat]);
    }
}
