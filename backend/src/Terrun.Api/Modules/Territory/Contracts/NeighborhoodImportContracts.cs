namespace Terrun.Api.Modules.Territory.Contracts;

// LLD §3.3 (#217, D-75): POST /admin/neighborhoods/import. A GeoJSON FeatureCollection like
// docs/producto/barrios/barrios-santo-domingo.geojson; other properties of a feature are ignored
public sealed record NeighborhoodImportRequest(string? Type, IReadOnlyList<NeighborhoodImportFeature>? Features)
{
    public const int MaxFeatures = 50;
}

public sealed record NeighborhoodImportFeature(string? Type, NeighborhoodGeometry? Geometry, NeighborhoodImportProperties? Properties);

// source: one (Oficina Nacional de Estadística), osm (OpenStreetMap) or manual (drawn from the avenues that limit it)
public sealed record NeighborhoodImportProperties(string? Name, string? Slug, string? City, string? Country, string? Source);

// The slugs of the file by what happened to them, and the zones that changed neighborhood
public sealed record NeighborhoodImportResponse(
    IReadOnlyList<string> Created,
    IReadOnlyList<string> Updated,
    IReadOnlyList<string> Unchanged,
    int ZonesReassigned);
