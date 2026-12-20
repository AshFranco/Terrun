using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Mvc;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Domain.Clubs;

namespace Terrun.Api.Modules.Clubs.Contracts;

// LLD §3.2 (M7, CTZ-69, RF-29; P-20, P-21, P-22, CTZ-71)

public sealed class CreateClubRequest
{
    public required string Name { get; init; }

    public string? Description { get; init; }

    public string? City { get; init; }

    public ClubPrivacy Privacy { get; init; } = ClubPrivacy.Open;
}

public sealed class UpdateClubRequest
{
    private readonly HashSet<string> _sentFields = [];

    public string? Name { get; set => Track(out field, value); }

    public string? Description { get; set => Track(out field, value); }

    public string? City { get; set => Track(out field, value); }

    public ClubPrivacy? Privacy { get; set => Track(out field, value); }

    public bool Has(string fieldName) => _sentFields.Contains(fieldName);

    private void Track<T>(out T field, T value, [CallerMemberName] string fieldName = "")
    {
        field = value;
        _sentFields.Add(fieldName);
    }
}

public sealed class JoinClubByCodeRequest
{
    public required string Code { get; init; }
}

public sealed class UpdateClubMemberRequest
{
    private readonly HashSet<string> _sentFields = [];

    public ClubRole? Role { get; set => Track(out field, value); }

    public ClubMemberStatus? Status { get; set => Track(out field, value); }

    public bool Has(string fieldName) => _sentFields.Contains(fieldName);

    private void Track<T>(out T field, T value, [CallerMemberName] string fieldName = "")
    {
        field = value;
        _sentFields.Add(fieldName);
    }
}

public sealed class ClubSearchQuery
{
    [FromQuery(Name = "search")]
    public string? Search { get; set; }

    [FromQuery(Name = "city")]
    public string? City { get; set; }
}

// Public club summary: never exposes inviteCode outside active membership
public sealed record ClubSummaryResponse(
    Guid Id,
    string Name,
    string Slug,
    string? Description,
    string? City,
    ClubPrivacy Privacy,
    int MemberCount,
    int OwnedZonesCount,
    ClubRole? MyRole,
    ClubMemberStatus? MyStatus);

public sealed record ClubDetailResponse(
    Guid Id,
    string Name,
    string Slug,
    string? InviteCode,
    string? Description,
    string? City,
    ClubPrivacy Privacy,
    int MemberCount,
    int OwnedZonesCount,
    ClubRole? MyRole,
    ClubMemberStatus? MyStatus,
    DateTimeOffset CreatedAt);

public sealed record ClubMemberResponse(
    Guid UserId,
    string Handle,
    string DisplayName,
    ClubRole Role,
    ClubMemberStatus Status,
    int OwnedZonesCount,
    DateTimeOffset JoinedAt);

public sealed record ClubZoneProperties(string H3, ZoneRunnerResponse Owner);

public sealed record ClubZoneFeature(string Type, ZoneGeometry Geometry, ClubZoneProperties Properties)
{
    public const string FeatureType = "Feature";
}

public sealed record ClubTerritoryResponse(
    string Type,
    Guid ClubId,
    int OwnedZonesCount,
    IReadOnlyList<ClubZoneFeature> Features)
{
    public const string FeatureCollectionType = "FeatureCollection";
}
