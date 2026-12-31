using System.Runtime.CompilerServices;

namespace Terrun.Api.Modules.Equipment.Contracts;

// LLD §3.2 (M4, CTZ-75; P-28)

public sealed class CreateShoeRequest
{
    public required string Brand { get; init; }

    public required string Model { get; init; }

    public string? Nickname { get; init; }

    // Meters it already had before Terrun
    public int InitialDistanceM { get; init; }

    public short RetirementKm { get; init; } = 700;

    public bool IsDefault { get; init; }
}

// JSON merge patch: only the fields that were sent change
public sealed class UpdateShoeRequest
{
    private readonly HashSet<string> _sentFields = [];

    public string? Brand { get; set => Track(out field, value); }

    public string? Model { get; set => Track(out field, value); }

    public string? Nickname { get; set => Track(out field, value); }

    public int? InitialDistanceM { get; set => Track(out field, value); }

    public short? RetirementKm { get; set => Track(out field, value); }

    public bool? IsDefault { get; set => Track(out field, value); }

    public bool? IsRetired { get; set => Track(out field, value); }

    public bool Has(string fieldName) => _sentFields.Contains(fieldName);

    private void Track<T>(out T field, T value, [CallerMemberName] string fieldName = "")
    {
        field = value;
        _sentFields.Add(fieldName);
    }
}

// TotalDistanceM includes InitialDistanceM; NeedsReplacement when it reaches RetirementKm
public sealed record ShoeResponse(
    Guid Id,
    string Brand,
    string Model,
    string? Nickname,
    int InitialDistanceM,
    long TotalDistanceM,
    short RetirementKm,
    bool NeedsReplacement,
    bool IsDefault,
    DateTimeOffset? RetiredAt,
    DateTimeOffset CreatedAt);
