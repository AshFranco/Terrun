using System.Text.RegularExpressions;
using FluentValidation;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Api.Modules.Territory.Services;

namespace Terrun.Api.Modules.Territory.Validators;

internal sealed class ZoneMapQueryValidator : AbstractValidator<ZoneMapQuery>
{
    public ZoneMapQueryValidator()
    {
        RuleFor(q => q.Bbox)
            .Must(bbox => BoundingBox.TryParse(bbox, out _))
            .WithMessage("bbox must be minLon,minLat,maxLon,maxLat in degrees, with min < max.");
    }
}

internal sealed class ConquestListQueryValidator : AbstractValidator<ConquestListQuery>
{
    public ConquestListQueryValidator()
    {
        RuleFor(q => q.Limit).InclusiveBetween(1, ConquestListQuery.MaxLimit);
        RuleFor(q => q.Cursor).Must(cursor => cursor is null || ConquestCursor.TryParse(cursor, out _)).WithMessage("The cursor is not valid.");
    }
}

internal sealed class ZoneEventListQueryValidator : AbstractValidator<ZoneEventListQuery>
{
    public ZoneEventListQueryValidator()
    {
        RuleFor(q => q.Limit).InclusiveBetween(1, ZoneEventListQuery.MaxLimit);
    }
}

internal sealed class NeighborhoodMapQueryValidator : AbstractValidator<NeighborhoodMapQuery>
{
    public NeighborhoodMapQueryValidator()
    {
        // Optional: without it come all the neighborhoods (CTZ-45)
        RuleFor(q => q.Bbox)
            .Must(bbox => BoundingBox.TryParse(bbox, out _))
            .When(q => q.Bbox is not null)
            .WithMessage("bbox must be minLon,minLat,maxLon,maxLat in degrees, with min < max.");
    }
}

// #217 (LLD §3.3, D-75). The features are checked in one pass that reports the first wrong one, as the points of an activity
internal sealed partial class NeighborhoodImportRequestValidator : AbstractValidator<NeighborhoodImportRequest>
{
    private const int _nameMaxLength = 80;
    private static readonly string[] _sources = ["one", "osm", "manual"];

    public NeighborhoodImportRequestValidator()
    {
        RuleFor(r => r.Type).Equal(NeighborhoodFeatureCollection.FeatureCollectionType);
        RuleFor(r => r.Features)
            .Cascade(CascadeMode.Stop)
            .NotEmpty()
            .Must(features => features!.Count <= NeighborhoodImportRequest.MaxFeatures)
            .WithMessage($"A file can carry at most {NeighborhoodImportRequest.MaxFeatures} neighborhoods.")
            .Custom((features, context) =>
            {
                if (FirstInvalidFeature(features!) is { } error)
                {
                    context.AddFailure(error);
                }
            });
    }

    private static string? FirstInvalidFeature(IReadOnlyList<NeighborhoodImportFeature> features)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < features.Count; i++)
        {
            var feature = features[i];
            var problem = FeatureProblem(feature)
                ?? (seen.Add($"{feature.Properties!.Country}:{feature.Properties.Slug}") ? null : "the slug is repeated in the file for the same country.");
            if (problem is not null)
            {
                return $"Feature {i}: {problem}";
            }
        }

        return null;
    }

    private static string? FeatureProblem(NeighborhoodImportFeature feature) => feature switch
    {
        { Type: not NeighborhoodFeature.FeatureType } => "type must be Feature.",
        { Properties: null } => "properties are required.",
        { Properties.Name: var name } when string.IsNullOrWhiteSpace(name) || name.Length > _nameMaxLength => $"name is required, up to {_nameMaxLength} characters.",
        { Properties.Slug: var slug } when slug is null || slug.Length > _nameMaxLength || !SlugPattern().IsMatch(slug) => "slug must be lowercase letters and digits joined by hyphens, such as bella-vista.",
        { Properties.City: var city } when string.IsNullOrWhiteSpace(city) || city.Length > _nameMaxLength => $"city is required, up to {_nameMaxLength} characters.",
        { Properties.Country: var country } when country is null || !CountryPattern().IsMatch(country) => "country must be the ISO 3166-1 alpha-2 code in capitals, such as DO.",
        { Properties.Source: var source } when !_sources.Contains(source) => "source must be one, osm or manual.",
        { Geometry: null } => "geometry is required.",
        _ => GeometryProblem(feature.Geometry),
    };

    private static string? GeometryProblem(NeighborhoodGeometry geometry)
    {
        if (geometry.Type != NeighborhoodGeometry.MultiPolygonType)
        {
            return "geometry must be a MultiPolygon.";
        }

        if (geometry.Coordinates is not { Count: > 0 } polygons || polygons.Any(p => p is not { Count: > 0 }))
        {
            return "geometry needs at least one polygon with its outer ring.";
        }

        foreach (var ring in polygons.SelectMany(p => p))
        {
            if (ring is not { Count: >= 4 })
            {
                return "every ring needs at least 4 positions.";
            }

            if (ring.Any(p => p is not { Length: 2 or 3 } || p[0] is < -180 or > 180 || p[1] is < -90 or > 90))
            {
                return "every position must be [lon, lat] in degrees.";
            }

            if (ring[0][0] != ring[^1][0] || ring[0][1] != ring[^1][1])
            {
                return "every ring must be closed (the last position equal to the first).";
            }
        }

        return NeighborhoodBoundaries.ToMultiPolygon(geometry).IsValid ? null : "geometry is not valid (it crosses itself or a hole leaves its polygon).";
    }

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex SlugPattern();

    [GeneratedRegex("^[A-Z]{2}$")]
    private static partial Regex CountryPattern();
}
