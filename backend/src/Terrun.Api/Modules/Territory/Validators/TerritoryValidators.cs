using FluentValidation;
using Terrun.Api.Modules.Territory.Contracts;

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
        RuleFor(q => q.Bbox)
            .Must(bbox => BoundingBox.TryParse(bbox, out _))
            .WithMessage("bbox must be minLon,minLat,maxLon,maxLat in degrees, with min < max.");
    }
}
