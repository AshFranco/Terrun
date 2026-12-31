using Microsoft.EntityFrameworkCore;
using Terrun.Domain.Activities;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Equipment.Services;

// CTZ-75: total_distance_m = what the shoe had when it was registered + its processed activities. It is always calculated
// again from them, never added up, so repeating it after an edit or a delete cannot count anything twice
public static class ShoeMileage
{
    public static Task RecalculateAsync(TerrunDbContext db, IReadOnlyCollection<Guid> shoeIds, CancellationToken cancellationToken, decimal extraM = 0) =>
        db.Shoes.Where(s => shoeIds.Contains(s.Id)).ExecuteUpdateAsync(
            set => set.SetProperty(s => s.TotalDistanceM, s => s.InitialDistanceM + (long)Math.Round(extraM + db.Activities
                .Where(a => a.ShoeId == s.Id && a.Status == ActivityStatus.Processed)
                .Sum(a => a.DistanceM ?? 0))),
            cancellationToken);
}
