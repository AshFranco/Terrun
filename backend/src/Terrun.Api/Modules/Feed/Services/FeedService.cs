using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Services;
using Terrun.Api.Modules.Feed.Contracts;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Api.Modules.Profiles.Services;
using Terrun.Api.Modules.Social.Services;
using Terrun.Domain.Activities;
using Terrun.Domain.Territory;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Feed.Services;

// LLD §3.2 (M6, RF-09, CTZ-61, D-46): the community feed. It shows the processed activities the runner can see
// (ActivityVisibility), and every conquest,
// dominion gained, steal and neighborhood crown (the territory is public, §7.2). Routes of others never include the first
// and last privacy.route_trim_m meters nor their privacy zones (RouteView). Newest first, with a keyset cursor over (time, item id)
public sealed class FeedService(TerrunDbContext db, SystemSettingsReader settings, PrivacyZoneService privacyZones)
{
    private const string _activityKind = "activity";
    private const string _conquestKind = "conquest";
    private const string _eventKind = "event";
    private const string _achievementKind = "achievement";

    public async Task<FeedPage> PageAsync(Guid viewerId, FeedQuery query, CancellationToken cancellationToken)
    {
        FeedCursor? cursor = query.Cursor is not null && FeedCursor.TryParse(query.Cursor, out var parsed) ? parsed : null;
        var take = query.Limit + 1;
        var trimM = await settings.GetAsync<int>(SystemSettingsReader.PrivacyRouteTrimM, cancellationToken);

        // Nothing of a runner separated by a block, and with scope=following only the caller and whoever they follow (#221)
        var hidden = SocialGraph.HiddenFor(db, viewerId);
        var followed = SocialGraph.FollowedBy(db, viewerId);
        var isFollowing = query.Scope == FeedScope.Following;
        var authors = db.Profiles.AsNoTracking()
            .Where(p => !hidden.Contains(p.UserId) && (!isFollowing || p.UserId == viewerId || followed.Contains(p.UserId)))
            .Select(p => p.UserId);

        var candidates = new List<FeedItem>();
        candidates.AddRange(await ActivitiesAsync(viewerId, authors, cursor, take, trimM, cancellationToken));
        candidates.AddRange(await ConquestsAsync(authors, cursor, take, cancellationToken));
        candidates.AddRange(await ZoneEventsAsync(authors, hidden, cursor, take, cancellationToken));
        candidates.AddRange(await AchievementsAsync(viewerId, authors, cursor, take, cancellationToken));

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
    private async Task<List<FeedItem>> ActivitiesAsync(
        Guid viewerId, IQueryable<Guid> authors, FeedCursor? cursor, int take, int trimM, CancellationToken cancellationToken)
    {
        var visible = db.Activities.AsNoTracking()
            .Where(ActivityVisibility.VisibleTo(viewerId, db))
            .Where(a => a.Status == ActivityStatus.Processed && authors.Contains(a.UserId));
        var hidden = SocialGraph.HiddenFor(db, viewerId);
        var rows = await Window(visible, a => a.EndedAt, q => q.ThenByDescending(a => a.Id), cursor, take)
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
                KudosCount = db.Kudos.Count(k => k.ActivityId == a.Id && !hidden.Contains(k.UserId)),
                CommentCount = db.Comments.Count(c => c.ActivityId == a.Id && c.DeletedAt == null && !hidden.Contains(c.UserId)),
                HasMyKudos = db.Kudos.Any(k => k.ActivityId == a.Id && k.UserId == viewerId),
            })
            .ToListAsync(cancellationToken);
        var areas = await privacyZones.HiddenAreasAsync([.. rows.Select(a => a.UserId).Distinct()], cancellationToken);
        return [.. rows.Select(a => new FeedItem(
            $"{_activityKind}:{a.Id:N}",
            FeedItemKind.Activity,
            a.EndedAt,
            new FeedRunner(a.UserId, a.Handle),
            new FeedActivity(a.Id, a.Type, a.Title, a.DistanceM, a.MovingTimeS, a.AvgPaceSPerKm, a.NewZones, a.XpEarned,
                RouteView.For(a.Route, a.UserId == viewerId, trimM, areas[a.UserId]), a.KudosCount, a.CommentCount, a.HasMyKudos),
            Zone: null,
            PreviousOwner: null))];
    }

    private async Task<List<FeedItem>> ConquestsAsync(IQueryable<Guid> authors, FeedCursor? cursor, int take, CancellationToken cancellationToken)
    {
        var rows = await Window(db.Conquests.AsNoTracking().Where(c => authors.Contains(c.UserId)), c => c.ConqueredAt, q => q.ThenByDescending(c => c.Id), cursor, take)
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

    // Dominions gained, steals and neighborhood crowns (CTZ-94: a crown has its neighborhood and the runner who lost it)
    private async Task<List<FeedItem>> ZoneEventsAsync(
        IQueryable<Guid> authors, IQueryable<Guid> hidden, FeedCursor? cursor, int take, CancellationToken cancellationToken)
    {
        var events = db.ZoneEvents.AsNoTracking()
            .Where(e => e.UserId != null && authors.Contains(e.UserId.Value)
                && (e.PreviousOwnerId == null || !hidden.Contains(e.PreviousOwnerId.Value))
                && (e.Type == ZoneEventType.OwnershipGained || e.Type == ZoneEventType.Stolen || e.Type == ZoneEventType.RulerGained));
        var rows = await (
            from e in Window(events, e => e.OccurredAt, q => q.ThenByDescending(e => e.Id), cursor, take)
            join runner in db.Profiles on e.UserId equals runner.UserId
            join previous in db.Profiles on e.PreviousOwnerId equals previous.UserId into previousOwners
            from previous in previousOwners.DefaultIfEmpty()
            join neighborhood in db.Neighborhoods on e.NeighborhoodId equals neighborhood.Id into neighborhoods
            from neighborhood in neighborhoods.DefaultIfEmpty()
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
                NeighborhoodId = neighborhood == null ? (Guid?)null : neighborhood.Id,
                NeighborhoodName = neighborhood == null ? null : neighborhood.Name,
                NeighborhoodSlug = neighborhood == null ? null : neighborhood.Slug,
            })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(e => new FeedItem(
            $"{_eventKind}:{e.Id:D20}",
            e.Type switch
            {
                ZoneEventType.Stolen => FeedItemKind.ZoneStolen,
                ZoneEventType.RulerGained => FeedItemKind.RulerGained,
                _ => FeedItemKind.OwnershipGained,
            },
            e.OccurredAt,
            new FeedRunner(e.RunnerId, e.Handle),
            Activity: null,
            e.Type == ZoneEventType.RulerGained || e.ZoneH3 is not { } h3 ? null : Zone(h3),
            e.Type is ZoneEventType.Stolen or ZoneEventType.RulerGained && e.PreviousId is { } id ? new FeedRunner(id, e.PreviousHandle!) : null,
            Neighborhood: e.NeighborhoodId is { } n ? new FeedNeighborhood(n, e.NeighborhoodName!, e.NeighborhoodSlug!) : null))];
    }

    // CTZ-70: medals unlocked; the ones of a private profile are shown only to its owner and followers (§7.2, D-46)
    private async Task<List<FeedItem>> AchievementsAsync(
        Guid viewerId, IQueryable<Guid> authors, FeedCursor? cursor, int take, CancellationToken cancellationToken)
    {
        var followed = SocialGraph.FollowedBy(db, viewerId);
        var visible = db.UserAchievements.AsNoTracking()
            .Where(u => authors.Contains(u.UserId)
                && (u.UserId == viewerId || followed.Contains(u.UserId) || !db.Profiles.Any(p => p.UserId == u.UserId && p.IsPrivate)));
        var rows = await (
            from u in Window(visible, u => u.EarnedAt, q => q.ThenByDescending(u => u.UserId).ThenByDescending(u => u.AchievementId), cursor, take)
            join a in db.Achievements on u.AchievementId equals a.Id
            join p in db.Profiles on u.UserId equals p.UserId
            select new { u.UserId, u.AchievementId, u.EarnedAt, p.Handle, a.Code, a.Name, a.Icon, a.Xp })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(r => new FeedItem(
            $"{_achievementKind}:{r.UserId:N}{r.AchievementId:N}",
            FeedItemKind.Achievement,
            r.EarnedAt,
            new FeedRunner(r.UserId, r.Handle),
            Activity: null,
            Zone: null,
            PreviousOwner: null,
            new FeedAchievement(r.Code, r.Name, r.Icon, r.Xp)))];
    }

    // The rows at the cursor's instant and the `take` before it (or the newest `take` without a cursor). The SQL order is
    // the same as the item order in memory (time, then id, both descending): uuid ordering in PostgreSQL is the order of
    // their hexadecimal ("N"), and event ids are zero-padded, so a tie at the boundary never drops the wrong row
    private static IQueryable<T> Window<T>(
        IQueryable<T> source,
        Expression<Func<T, DateTimeOffset>> time,
        Func<IOrderedQueryable<T>, IOrderedQueryable<T>> tieBreak,
        FeedCursor? cursor,
        int take)
    {
        if (cursor is not { } c)
        {
            return tieBreak(source.OrderByDescending(time)).Take(take);
        }

        var parameter = time.Parameters[0];
        var at = Expression.Constant(c.OccurredAt);
        var equal = Expression.Lambda<Func<T, bool>>(Expression.Equal(time.Body, at), parameter);
        var before = Expression.Lambda<Func<T, bool>>(Expression.LessThan(time.Body, at), parameter);
        return source.Where(equal).Concat(tieBreak(source.Where(before).OrderByDescending(time)).Take(take));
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
