using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Api.Modules.Activities.Services;
using Terrun.Api.Modules.Profiles.Photos;
using Terrun.Api.Modules.Social.Contracts;
using Terrun.Domain.Activities;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Domain.Social;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Social.Services;

// LLD §3.2 and §7.2 (#221): other runners, as the caller may see them. Someone blocked in either direction, suspended or
// deleted answers the same 404 as someone who does not exist
public sealed class RunnerDirectory(TerrunDbContext db, IPhotoStorage photos)
{
    // P-19: by handle or name; the handles that start with the text go first
    public async Task<IReadOnlyList<RunnerSummaryResponse>> SearchAsync(Guid viewerId, RunnerSearchQuery query, CancellationToken cancellationToken)
    {
        var text = query.Search.Trim().TrimStart('@').Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
        var (prefix, anywhere) = ($"{text}%", $"%{text}%");
        var ids = await VisibleRunners(viewerId)
            .Where(p => p.UserId != viewerId
                && (EF.Functions.ILike(p.Handle, anywhere, "\\") || EF.Functions.ILike(p.DisplayName, anywhere, "\\")))
            .OrderByDescending(p => EF.Functions.ILike(p.Handle, prefix, "\\"))
            .ThenBy(p => p.Handle)
            .Select(p => p.UserId)
            .Take(query.Limit)
            .ToListAsync(cancellationToken);
        var runners = await SummariesAsync(viewerId, ids, cancellationToken);
        return [.. ids.Select(id => runners[id])];
    }

    // P-16
    public async Task<RunnerProfileResponse> GetAsync(Guid viewerId, Guid userId, CancellationToken cancellationToken)
    {
        await EnsureVisibleAsync(viewerId, userId, cancellationToken);
        var runner = (await SummariesAsync(viewerId, [userId], cancellationToken))[userId];
        var followsMe = await db.Follows.AnyAsync(f => f.FollowerId == userId && f.FolloweeId == viewerId && f.Status == FollowStatus.Accepted, cancellationToken);
        if (!CanSeeDetails(viewerId, runner))
        {
            return new RunnerProfileResponse(runner, IsMe: false, followsMe, Details: null);
        }

        var details = await (
            from p in db.Profiles.AsNoTracking()
            join s in db.UserStats.AsNoTracking() on p.UserId equals s.UserId
            join u in db.Users.AsNoTracking() on p.UserId equals u.Id
            where p.UserId == userId
            select new RunnerDetailsResponse(
                p.Bio, p.City, p.Country,
                db.Follows.Count(f => f.FolloweeId == userId && f.Status == FollowStatus.Accepted),
                db.Follows.Count(f => f.FollowerId == userId && f.Status == FollowStatus.Accepted),
                s.TotalDistanceM, s.TotalTimeS, s.TotalActivities, s.ZonesConquered, s.ZonesOwned, s.TotalXp,
                s.CurrentStreakWeeks, s.LongestStreakWeeks, u.CreatedAt))
            .SingleAsync(cancellationToken);
        return new RunnerProfileResponse(runner, viewerId == userId, followsMe, details);
    }

    // P-16: only what ActivityVisibility lets the caller see, so a private profile gives an empty page
    public async Task<ActivityPage> ActivitiesAsync(Guid viewerId, Guid userId, SocialPageQuery query, CancellationToken cancellationToken)
    {
        await EnsureVisibleAsync(viewerId, userId, cancellationToken);
        var activities = db.Activities.AsNoTracking()
            .Where(ActivityVisibility.VisibleTo(viewerId, db))
            .Where(a => a.UserId == userId && a.Status == ActivityStatus.Processed);
        if (query.Cursor is not null && ActivityCursor.TryParse(query.Cursor, out var cursor))
        {
            activities = activities.Where(a => a.StartedAt < cursor.StartedAt || (a.StartedAt == cursor.StartedAt && a.Id < cursor.Id));
        }

        var page = await activities
            .OrderByDescending(a => a.StartedAt).ThenByDescending(a => a.Id)
            .Take(query.Limit + 1)
            .Select(a => new ActivityListItem(
                a.Id, a.Type, a.Title, a.Visibility, a.Status, a.StatusReason, a.StartedAt, a.EndedAt,
                a.DistanceM, a.MovingTimeS, a.AvgPaceSPerKm, a.ElevationGainM, a.Calories, a.NewZones))
            .ToListAsync(cancellationToken);
        var hasMore = page.Count > query.Limit;
        var items = hasMore ? page[..query.Limit] : page;
        return new ActivityPage(items, hasMore ? new ActivityCursor(items[^1].StartedAt, items[^1].Id).Encode() : null);
    }

    // The territory is public, also the one of a private profile (§7.2, D-46)
    public async Task<RunnerTerritoryResponse> TerritoryAsync(Guid viewerId, Guid userId, CancellationToken cancellationToken)
    {
        await EnsureVisibleAsync(viewerId, userId, cancellationToken);
        var owned = await db.ZoneOwnerships.AsNoTracking()
            .Where(o => o.OwnerId == userId)
            .OrderByDescending(o => o.OwnerPoints).ThenBy(o => o.ZoneH3)
            .ToListAsync(cancellationToken);
        return new RunnerTerritoryResponse(owned.Count, [.. owned.Select(o =>
        {
            var center = H3Grid.ZoneCenter(o.ZoneH3);
            return new RunnerZoneResponse(H3Grid.ToHex(o.ZoneH3), [center.Lon, center.Lat], o.OwnerPoints, o.OwnedSince);
        })]);
    }

    public async Task EnsureVisibleAsync(Guid viewerId, Guid userId, CancellationToken cancellationToken)
    {
        if (!await VisibleRunners(viewerId).AnyAsync(p => p.UserId == userId, cancellationToken))
        {
            throw new NotFoundException("The runner does not exist.");
        }
    }

    public async Task<bool> CanSeeDetailsAsync(Guid viewerId, Guid userId, CancellationToken cancellationToken) =>
        CanSeeDetails(viewerId, (await SummariesAsync(viewerId, [userId], cancellationToken))[userId]);

    public async Task<Dictionary<Guid, RunnerSummaryResponse>> SummariesAsync(Guid viewerId, IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken)
    {
        var rows = await (
            from p in db.Profiles.AsNoTracking()
            join s in db.UserStats.AsNoTracking() on p.UserId equals s.UserId
            where userIds.Contains(p.UserId)
            select new
            {
                p.UserId,
                p.DisplayName,
                p.Handle,
                p.PhotoUrl,
                s.Level,
                p.IsPrivate,
                Follow = db.Follows.Where(f => f.FollowerId == viewerId && f.FolloweeId == p.UserId).Select(f => (FollowStatus?)f.Status).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        return rows.ToDictionary(
            r => r.UserId,
            r => new RunnerSummaryResponse(
                r.UserId, r.DisplayName, r.Handle, r.PhotoUrl is { } key ? photos.PublicUrl(key)?.AbsoluteUri : null, r.Level, r.IsPrivate, r.Follow));
    }

    // The active runners the caller is not separated from by a block
    public IQueryable<Domain.Profiles.Profile> VisibleRunners(Guid viewerId)
    {
        var hidden = SocialGraph.HiddenFor(db, viewerId);
        return db.Profiles.AsNoTracking()
            .Where(p => !hidden.Contains(p.UserId) && db.Users.Any(u => u.Id == p.UserId && u.Status == UserStatus.Active));
    }

    private static bool CanSeeDetails(Guid viewerId, RunnerSummaryResponse runner) =>
        runner.Id == viewerId || !runner.IsPrivate || runner.FollowStatus == FollowStatus.Accepted;
}
