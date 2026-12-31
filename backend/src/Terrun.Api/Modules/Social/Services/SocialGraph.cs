using Terrun.Domain.Social;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Social.Services;

// LLD §7.2: the two sets every visibility rule is made of. They are queries, so the rule stays inside the SQL of whoever
// uses them
public static class SocialGraph
{
    // Blocked in either direction: neither of the two sees the other
    public static IQueryable<Guid> HiddenFor(TerrunDbContext db, Guid viewerId) =>
        db.UserBlocks.Where(b => b.BlockerId == viewerId || b.BlockedId == viewerId)
            .Select(b => b.BlockerId == viewerId ? b.BlockedId : b.BlockerId);

    // The runners the viewer follows, accepted
    public static IQueryable<Guid> FollowedBy(TerrunDbContext db, Guid viewerId) =>
        db.Follows.Where(f => f.FollowerId == viewerId && f.Status == FollowStatus.Accepted).Select(f => f.FolloweeId);
}
