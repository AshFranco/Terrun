using Microsoft.AspNetCore.Mvc;
using Terrun.Domain.Territory;

namespace Terrun.Api.Modules.Territory.Contracts;

// LLD §3.3 (CTZ-41, D-41; ownership CTZ-50, D-43): the map, the detail of a zone and the runner's territory. A zone is
// its H3 index as a lowercase hexadecimal string. pointsExpireOn is only shown to the owner (§7.2: of a ruler only the
// @handle and the points are public)

// RF-19: free = the zone exists but the runner has no sub-cell there; zones nobody has touched are not returned and the
// app draws them as free
public enum ZoneStatus
{
    Free,
    InProgress,
    Conquered,
    OwnedByMe,
    OwnedByOther,
}

public sealed record ZoneGeometry(string Type, IReadOnlyList<IReadOnlyList<double[]>> Coordinates)
{
    public const string PolygonType = "Polygon";
}

// LLD §7.2: of a ruler only the @handle and the points are public
public sealed record ZoneRunnerResponse(Guid Id, string Handle, int Points);

public sealed record ZoneProperties(
    string H3,
    ZoneStatus Status,
    int MyProgress,
    bool IsConquered,
    ZoneRunnerResponse? Owner,
    DateOnly? PointsExpireOn);

public sealed record ZoneFeature(string Type, ZoneGeometry Geometry, ZoneProperties Properties)
{
    public const string FeatureType = "Feature";
}

public sealed record ZoneFeatureCollection(string Type, IReadOnlyList<ZoneFeature> Features)
{
    public const string FeatureCollectionType = "FeatureCollection";
}

// RF-21 (P-13): the 7 sub-cells of the zone for the runner; bit n of cellMask = sub-cell n
public sealed record ZoneProgressResponse(int CellMask, int VisitedCells, int ConquestThreshold);

// RF-21 (P-13): one of the 7 sub-cells, with its hexagon, so the app draws them without an H3 library
public sealed record SubCellResponse(int Position, ZoneGeometry Geometry, bool IsVisited);

public sealed record ZoneDetailResponse(
    string H3,
    ZoneGeometry Geometry,
    IReadOnlyList<SubCellResponse> SubCells,
    double[] Center,
    ZoneStatus Status,
    ZoneProgressResponse MyProgress,
    DateTimeOffset? ConqueredAt,
    int TotalConquerors,
    ZoneRunnerResponse? Owner,
    DateOnly? PointsExpireOn,
    IReadOnlyList<ZoneRunnerResponse> Top,
    ZoneNeighborhoodResponse? Neighborhood);

public sealed record TerritorySummaryResponse(int ZonesConquered, int ZonesInProgress, int ZonesOwned, int ZonesAtRisk);

public sealed record ConquestItem(string H3, double[] Center, DateTimeOffset ConqueredAt, Guid? ActivityId);

public sealed record ConquestPage(IReadOnlyList<ConquestItem> Items, string? NextCursor);

public sealed class ZoneMapQuery
{
    // minLon,minLat,maxLon,maxLat in degrees (WGS84)
    [FromQuery(Name = "bbox")]
    public string? Bbox { get; set; }
}

public sealed class ConquestListQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;

    [FromQuery(Name = "cursor")]
    public string? Cursor { get; set; }
}

// LLD §3.3 (CTZ-50): a runner in the history of a zone (only the @handle is public, §7.2)
public sealed record ZoneEventRunner(Guid Id, string Handle);

public sealed record ZoneEventResponse(ZoneEventType Type, ZoneEventRunner? User, ZoneEventRunner? PreviousOwner, int Points, DateTimeOffset OccurredAt);

// margin = points over the second runner (all the owner's points if nobody else has any)
public sealed record OwnedZoneItem(string H3, double[] Center, int Points, int Margin, DateTimeOffset? OwnedSince, DateOnly PointsExpireOn, bool IsAtRisk);

public sealed class ZoneEventListQuery
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [FromQuery(Name = "limit")]
    public int Limit { get; set; } = DefaultLimit;
}
