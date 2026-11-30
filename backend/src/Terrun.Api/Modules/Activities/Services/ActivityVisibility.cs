using System.Linq.Expressions;
using Terrun.Domain.Activities;
using Terrun.Domain.Common;
using Terrun.Domain.Profiles;

namespace Terrun.Api.Modules.Activities.Services;

// LLD §7.2: the owner sees every activity of their own, in any state. Other runners only see processed public
// activities of runners whose profile is not private (a private profile shows only name, photo and level to non
// followers, D-46); "followers" is owner-only until the follow table exists (P2, D-38). The rule goes inside the SQL
// query, never after it, so nothing leaks (IDOR)
internal static class ActivityVisibility
{
    public static Expression<Func<Activity, bool>> VisibleTo(Guid viewerId, IQueryable<Profile> profiles) =>
        a => a.UserId == viewerId
            || (a.Visibility == Visibility.Public
                && a.Status == ActivityStatus.Processed
                && !profiles.Any(p => p.UserId == a.UserId && p.IsPrivate));
}
