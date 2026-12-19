using System.Net;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Territory.Services;

// LLD §3.3 and §4.3 (#217, D-75): loads or corrects the boundaries of neighborhoods. A neighborhood is identified by its
// country and slug (its id is the UUID v5 of D-72), so the CTZ-94 file imported again changes nothing. The ones that are
// not in the file stay as they are. Everything happens in one transaction: the boundaries, the zones that change
// neighborhood (with their city and country), the crowns of the neighborhoods involved and the audit
public sealed class NeighborhoodImportService(TerrunDbContext db, NeighborhoodRulerLedger rulers, TimeProvider clock)
{
    // Two imports at once would recalculate the same zones; the second waits for the first
    private const long _importLock = 217;

    public async Task<NeighborhoodImportResponse> ImportAsync(Guid adminId, NeighborhoodImportRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        var items = request.Features!
            .Select((feature, index) => (
                Index: index,
                Id: NeighborhoodBoundaries.IdFor(feature.Properties!.Country!, feature.Properties.Slug!),
                Properties: feature.Properties,
                Boundary: NeighborhoodBoundaries.ToMultiPolygon(feature.Geometry!)))
            .ToList();
        var ids = items.Select(i => i.Id).ToList();

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({_importLock})", cancellationToken);

        var existing = await db.Neighborhoods.Where(n => ids.Contains(n.Id)).ToDictionaryAsync(n => n.Id, cancellationToken);
        var created = new List<string>();
        var updated = new List<string>();
        var unchanged = new List<string>();
        foreach (var item in items)
        {
            var source = Enum.Parse<NeighborhoodSource>(item.Properties.Source!, ignoreCase: true);
            if (!existing.TryGetValue(item.Id, out var neighborhood))
            {
                db.Neighborhoods.Add(new Neighborhood
                {
                    Id = item.Id,
                    Name = item.Properties.Name!.Trim(),
                    Slug = item.Properties.Slug!,
                    City = item.Properties.City!.Trim(),
                    Country = item.Properties.Country!,
                    Boundary = item.Boundary,
                    Source = source,
                });
                db.NeighborhoodRulers.Add(new NeighborhoodRuler { NeighborhoodId = item.Id, RecalculatedAt = clock.GetUtcNow() });
                created.Add(item.Properties.Slug!);
                continue;
            }

            if (neighborhood.Name == item.Properties.Name!.Trim() && neighborhood.City == item.Properties.City!.Trim()
                && neighborhood.Source == source && neighborhood.Boundary.EqualsTopologically(item.Boundary))
            {
                unchanged.Add(item.Properties.Slug!);
                continue;
            }

            neighborhood.Name = item.Properties.Name!.Trim();
            neighborhood.City = item.Properties.City!.Trim();
            neighborhood.Source = source;
            neighborhood.Boundary = item.Boundary;
            updated.Add(item.Properties.Slug!);
        }

        await db.SaveChangesAsync(cancellationToken);

        var changedIds = items.Where(i => !unchanged.Contains(i.Properties.Slug!)).Select(i => i.Id).ToArray();
        var zonesReassigned = 0;
        if (changedIds.Length > 0)
        {
            await EnsureNoOverlapAsync(items.Where(i => changedIds.Contains(i.Id)).ToDictionary(i => i.Id, i => i.Index), cancellationToken);
            zonesReassigned = await ReassignZonesAsync(changedIds, cancellationToken);
        }

        db.RecordNeighborhoodImport(adminId, created, updated, zonesReassigned, ip);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return new NeighborhoodImportResponse(created, updated, unchanged, zonesReassigned);
    }

    // A zone belongs to the neighborhood that contains its center: two neighborhoods that share more than a border would
    // fight for the same zones. Touching is fine (the 6 of CTZ-94 do)
    private async Task EnsureNoOverlapAsync(IReadOnlyDictionary<Guid, int> imported, CancellationToken cancellationToken)
    {
        var ids = imported.Keys.ToArray();
        var overlap = await db.Database.SqlQuery<OverlapRow>(
            $"""
            SELECT a.id AS imported_id, b.slug AS other_slug
            FROM neighborhood a
            JOIN neighborhood b ON b.id <> a.id AND ST_Relate(a.boundary::geometry, b.boundary::geometry, '2********')
            WHERE a.id = ANY({ids})
            ORDER BY a.id, b.slug
            LIMIT 1
            """).ToListAsync(cancellationToken);
        if (overlap is [var row])
        {
            throw new FieldValidationException("features", $"Feature {imported[row.ImportedId]}: the boundary overlaps the neighborhood {row.OtherSlug}.");
        }
    }

    // The zones that may change: the ones of the neighborhoods in the file and the ones whose center now falls inside one
    // of them. Each takes the neighborhood that contains its center (the lowest id on a shared border, as a new zone does
    // in TerritoryLedger), or none. Locked in ascending order, like every writer of zones
    private async Task<int> ReassignZonesAsync(Guid[] neighborhoods, CancellationToken cancellationToken)
    {
        var moves = await db.Database.SqlQuery<ZoneMoveRow>(
            $"""
            SELECT z.h3, z.neighborhood_id AS old_neighborhood_id, n.id AS new_neighborhood_id
            FROM zone z
            LEFT JOIN LATERAL (
                SELECT id, city, country FROM neighborhood
                WHERE ST_Covers(boundary, z.center)
                ORDER BY id
                LIMIT 1
            ) AS n ON true
            WHERE (z.neighborhood_id = ANY({neighborhoods})
                   OR EXISTS (SELECT 1 FROM neighborhood a WHERE a.id = ANY({neighborhoods}) AND ST_Covers(a.boundary, z.center)))
              AND (z.neighborhood_id IS DISTINCT FROM n.id OR z.city IS DISTINCT FROM n.city OR z.country IS DISTINCT FROM n.country)
            ORDER BY z.h3
            FOR UPDATE OF z
            """).ToListAsync(cancellationToken);
        if (moves.Count == 0)
        {
            return 0;
        }

        var zones = moves.Select(m => m.H3).ToArray();
        await db.Database.ExecuteSqlAsync(
            $"""
            UPDATE zone z SET neighborhood_id = n.id, city = n.city, country = n.country
            FROM zone current
            LEFT JOIN LATERAL (
                SELECT id, city, country FROM neighborhood
                WHERE ST_Covers(boundary, current.center)
                ORDER BY id
                LIMIT 1
            ) AS n ON true
            WHERE z.h3 = current.h3 AND z.h3 = ANY({zones})
            """,
            cancellationToken);

        // The crowns of the neighborhoods that lost or won zones, in ascending order (LLD §4.3); a neighborhood whose city
        // changed but kept its zones is recalculated too, which changes nothing
        var crowns = moves.SelectMany(m => new[] { m.OldNeighborhoodId, m.NewNeighborhoodId })
            .OfType<Guid>()
            .Distinct()
            .ToList();
        await rulers.RecalculateNeighborhoodsAsync(crowns, cancellationToken);

        return moves.Count(m => m.OldNeighborhoodId != m.NewNeighborhoodId);
    }

    private sealed record OverlapRow(Guid ImportedId, string OtherSlug);

    private sealed record ZoneMoveRow(long H3, Guid? OldNeighborhoodId, Guid? NewNeighborhoodId);
}
