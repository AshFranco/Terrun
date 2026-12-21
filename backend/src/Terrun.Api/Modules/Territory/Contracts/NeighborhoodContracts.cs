using Microsoft.AspNetCore.Mvc;

namespace Terrun.Api.Modules.Territory.Contracts;

// LLD §3.3 (CTZ-94, RF-23, D-72): the neighborhoods of the map (P-07), the detail of one (P-34) and the runner's
// neighborhoods. Of a ruler only the @handle and the number of zones are public (§7.2)

// GeoJSON MultiPolygon: polygons -> rings -> [lon, lat] positions, each ring closed
public sealed record NeighborhoodGeometry(string Type, IReadOnlyList<IReadOnlyList<IReadOnlyList<double[]>>> Coordinates)
{
    public const string MultiPolygonType = "MultiPolygon";
}

public sealed record NeighborhoodRulerResponse(Guid Id, string Handle, int ZonesOwned, DateTimeOffset Since);

public sealed record NeighborhoodProperties(Guid Id, string Name, string Slug, NeighborhoodRulerResponse? Ruler);

public sealed record NeighborhoodFeature(string Type, NeighborhoodGeometry Geometry, NeighborhoodProperties Properties)
{
    public const string FeatureType = "Feature";
}

public sealed record NeighborhoodFeatureCollection(string Type, IReadOnlyList<NeighborhoodFeature> Features)
{
    public const string FeatureCollectionType = "FeatureCollection";
}

// A runner in the table of a neighborhood: zones they dominate there. Ties: the ruler first, then who got there first
public sealed record NeighborhoodStandingResponse(int Rank, Guid Id, string Handle, int ZonesOwned);

public sealed record NeighborhoodDetailResponse(
    Guid Id,
    string Name,
    string Slug,
    string City,
    string Country,
    NeighborhoodGeometry Geometry,
    double[] Center,
    NeighborhoodRulerResponse? Ruler,
    int MinZonesForRuler,
    IReadOnlyList<NeighborhoodStandingResponse> Top,
    int MyZonesOwned,
    int? MyRank);

// /me/neighborhoods: the neighborhoods where the runner dominates at least one zone
public sealed record MyNeighborhoodItem(Guid Id, string Name, string Slug, int MyZonesOwned, int MyRank, bool IsRuler, NeighborhoodRulerResponse? Ruler);

// The neighborhood of a zone (P-13)
public sealed record ZoneNeighborhoodResponse(Guid Id, string Name, string Slug);

public sealed class NeighborhoodMapQuery
{
    // minLon,minLat,maxLon,maxLat in degrees (WGS84); optional, without it come all the neighborhoods
    [FromQuery(Name = "bbox")]
    public string? Bbox { get; set; }
}
