using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Profiles.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Profiles;
using Terrun.Engine.Tracks;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Profiles.Services;

// LLD §3.2 and §7.2 (CTZ-75): places whose surroundings are hidden from others on the runner's routes. They apply when a
// route is read, so a new zone also protects the activities already published
public sealed class PrivacyZoneService(TerrunDbContext db, TimeProvider clock)
{
    public const int MaxPerRunner = 5;
    private const int _wgs84Srid = 4326;

    public async Task<IReadOnlyList<PrivacyZoneResponse>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var zones = await db.PrivacyZones.AsNoTracking().Where(z => z.UserId == userId).OrderBy(z => z.CreatedAt).ToListAsync(cancellationToken);
        return [.. zones.Select(ToResponse)];
    }

    public async Task<PrivacyZoneResponse> CreateAsync(Guid userId, CreatePrivacyZoneRequest request, CancellationToken cancellationToken)
    {
        // The lock keeps two requests at once from going over the limit
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await Platform.RunnerLock.AcquireAsync(db, userId, cancellationToken);
        if (await db.PrivacyZones.CountAsync(z => z.UserId == userId, cancellationToken) >= MaxPerRunner)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, $"A runner can have at most {MaxPerRunner} privacy zones.");
        }

        var zone = new PrivacyZone
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Name = request.Name.Trim(),
            Center = new Point(request.Lon, request.Lat) { SRID = _wgs84Srid },
            RadiusM = request.RadiusM,
            CreatedAt = clock.GetUtcNow(),
        };
        db.PrivacyZones.Add(zone);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(zone);
    }

    public async Task DeleteAsync(Guid userId, Guid zoneId, CancellationToken cancellationToken)
    {
        if (await db.PrivacyZones.Where(z => z.Id == zoneId && z.UserId == userId).ExecuteDeleteAsync(cancellationToken) == 0)
        {
            throw new NotFoundException("The privacy zone does not exist or is not yours.");
        }
    }

    // What to hide on the routes of these runners when someone else reads them
    public async Task<ILookup<Guid, HiddenArea>> HiddenAreasAsync(IReadOnlyCollection<Guid> ownerIds, CancellationToken cancellationToken)
    {
        var zones = await db.PrivacyZones.AsNoTracking().Where(z => ownerIds.Contains(z.UserId)).ToListAsync(cancellationToken);
        return zones.ToLookup(z => z.UserId, z => new HiddenArea(z.Center.Y, z.Center.X, z.RadiusM));
    }

    private static PrivacyZoneResponse ToResponse(PrivacyZone z) => new(z.Id, z.Name, z.Center.Y, z.Center.X, z.RadiusM, z.CreatedAt);
}
