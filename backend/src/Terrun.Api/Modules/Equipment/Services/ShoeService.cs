using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Equipment.Contracts;
using Terrun.Domain.Equipment;
using Terrun.Domain.Errors;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Equipment.Services;

// LLD §3.2 (M4, CTZ-75): the runner's shoes. A shoe of someone else answers the same 404 as a missing one
public sealed class ShoeService(TerrunDbContext db, TimeProvider clock)
{
    private const int _metersPerKm = 1000;

    // The default one first, then the ones in use and at the end the retired ones
    public async Task<IReadOnlyList<ShoeResponse>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var shoes = await db.Shoes.AsNoTracking()
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.IsDefault)
            .ThenBy(s => s.RetiredAt != null)
            .ThenByDescending(s => s.CreatedAt)
            .ToListAsync(cancellationToken);
        return [.. shoes.Select(ToResponse)];
    }

    public async Task<ShoeResponse> CreateAsync(Guid userId, CreateShoeRequest request, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await Platform.RunnerLock.AcquireAsync(db, userId, cancellationToken);
        if (request.IsDefault)
        {
            await ClearDefaultAsync(userId, cancellationToken);
        }

        var shoe = new Shoe
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Brand = request.Brand.Trim(),
            Model = request.Model.Trim(),
            Nickname = Optional(request.Nickname),
            InitialDistanceM = request.InitialDistanceM,
            TotalDistanceM = request.InitialDistanceM,
            RetirementKm = request.RetirementKm,
            IsDefault = request.IsDefault,
            CreatedAt = clock.GetUtcNow(),
        };
        db.Shoes.Add(shoe);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ToResponse(shoe);
    }

    public async Task<ShoeResponse> UpdateAsync(Guid userId, Guid shoeId, UpdateShoeRequest request, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await Platform.RunnerLock.AcquireAsync(db, userId, cancellationToken);
        var shoe = await OwnedAsync(userId, shoeId, cancellationToken);

        shoe.Brand = request.Brand?.Trim() ?? shoe.Brand;
        shoe.Model = request.Model?.Trim() ?? shoe.Model;
        shoe.InitialDistanceM = request.InitialDistanceM ?? shoe.InitialDistanceM;
        shoe.RetirementKm = request.RetirementKm ?? shoe.RetirementKm;
        if (request.Has(nameof(UpdateShoeRequest.Nickname)))
        {
            shoe.Nickname = Optional(request.Nickname);
        }

        if (request.IsRetired is { } isRetired)
        {
            shoe.RetiredAt = isRetired ? shoe.RetiredAt ?? clock.GetUtcNow() : null;
        }

        var isDefault = request.IsDefault ?? (shoe.IsDefault && shoe.RetiredAt is null);
        if (isDefault && shoe.RetiredAt is not null)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "A retired shoe cannot be the default one.");
        }

        if (isDefault && !shoe.IsDefault)
        {
            await ClearDefaultAsync(userId, cancellationToken);
        }

        shoe.IsDefault = isDefault;
        await db.SaveChangesAsync(cancellationToken);
        if (request.InitialDistanceM is not null)
        {
            await ShoeMileage.RecalculateAsync(db, [shoeId], cancellationToken);
            await db.Entry(shoe).ReloadAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return ToResponse(shoe);
    }

    // LLD §3.2: only a shoe without activities is deleted; one that was used is retired, so its history stays
    public async Task DeleteAsync(Guid userId, Guid shoeId, CancellationToken cancellationToken)
    {
        await OwnedAsync(userId, shoeId, cancellationToken);
        var deleted = await db.Shoes
            .Where(s => s.Id == shoeId && s.UserId == userId && !db.Activities.Any(a => a.ShoeId == s.Id))
            .ExecuteDeleteAsync(cancellationToken);
        if (deleted == 0)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "A shoe with activities cannot be deleted; retire it instead.");
        }
    }

    private async Task<Shoe> OwnedAsync(Guid userId, Guid shoeId, CancellationToken cancellationToken) =>
        await db.Shoes.SingleOrDefaultAsync(s => s.Id == shoeId && s.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("The shoe does not exist or is not yours.");

    // Before saving the new one: the partial unique index allows only one default per runner
    private Task ClearDefaultAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Shoes.Where(s => s.UserId == userId && s.IsDefault)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.IsDefault, false), cancellationToken);

    private static string? Optional(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static ShoeResponse ToResponse(Shoe s) => new(
        s.Id, s.Brand, s.Model, s.Nickname, s.InitialDistanceM, s.TotalDistanceM, s.RetirementKm,
        s.TotalDistanceM >= (long)s.RetirementKm * _metersPerKm, s.IsDefault, s.RetiredAt, s.CreatedAt);
}
