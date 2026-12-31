using System.Linq.Expressions;
using Terrun.Api.Modules.Social.Services;
using Terrun.Domain.Activities;
using Terrun.Domain.Common;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Activities.Services;

// LLD §7.2: the owner sees every activity of their own, in any state. Other runners only see processed ones, never those
// of a suspended or deleted account nor of someone they are separated from by a block: the public ones of a profile that is not private, and the public and
// "followers" ones of whoever accepted them as a follower (#221). The rule goes inside the SQL query, never after it, so
// nothing leaks (IDOR)
internal static class ActivityVisibility
{
    public static Expression<Func<Activity, bool>> VisibleTo(Guid viewerId, TerrunDbContext db)
    {
        var hidden = SocialGraph.HiddenFor(db, viewerId);
        var followed = SocialGraph.FollowedBy(db, viewerId);
        return a => a.UserId == viewerId
            || (a.Status == ActivityStatus.Processed
                && !hidden.Contains(a.UserId)
                && db.Users.Any(u => u.Id == a.UserId && u.Status == UserStatus.Active)
                && ((a.Visibility == Visibility.Public && !db.Profiles.Any(p => p.UserId == a.UserId && p.IsPrivate))
                    || (a.Visibility != Visibility.Private && followed.Contains(a.UserId))));
    }
}
