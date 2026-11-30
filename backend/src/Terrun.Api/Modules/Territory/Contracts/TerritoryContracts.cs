using Microsoft.AspNetCore.Mvc;

namespace Terrun.Api.Modules.Territory.Contracts;

// LLD §3.3 (CTZ-41, D-41): the map, the detail of a zone and the runner's territory. A zone is its H3 index as a
// lowercase hexadecimal string. Ownership (owner, points, expiry) arrives with CTZ-50: until then it is null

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

public sealed record ZoneDetailResponse(
    string H3,
    ZoneGeometry Geometry,
    double[] Center,
    ZoneStatus Status,
    ZoneProgressResponse MyProgress,
    DateTimeOffset? ConqueredAt,
    int TotalConquerors,
    ZoneRunnerResponse? Owner,
    DateOnly? PointsExpireOn,
    IReadOnlyList<ZoneRunnerResponse> Top);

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
