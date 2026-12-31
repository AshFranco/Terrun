namespace Terrun.Api.Modules.Profiles.Contracts;

// LLD §3.2 (M2, CTZ-75; P-31). Only its owner ever sees a privacy zone

public sealed class CreatePrivacyZoneRequest
{
    public required string Name { get; init; }

    public required double Lat { get; init; }

    public required double Lon { get; init; }

    public required short RadiusM { get; init; }
}

public sealed record PrivacyZoneResponse(Guid Id, string Name, double Lat, double Lon, short RadiusM, DateTimeOffset CreatedAt);
