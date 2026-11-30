using Microsoft.EntityFrameworkCore;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Platform;

// D-40 and D-47: what changes the territory and the progression of one runner (processing an activity, deleting one) goes
// one at a time. A transaction-level advisory lock is safe behind the Neon pooler and is released at commit or rollback;
// taking it twice in the same transaction is harmless
public static class RunnerLock
{
    public static Task AcquireAsync(TerrunDbContext db, Guid userId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({"territory:" + userId}, 0))", cancellationToken);
}
