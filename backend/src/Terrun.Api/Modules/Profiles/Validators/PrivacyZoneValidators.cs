using FluentValidation;
using Terrun.Api.Modules.Profiles.Contracts;

namespace Terrun.Api.Modules.Profiles.Validators;

internal sealed class CreatePrivacyZoneRequestValidator : AbstractValidator<CreatePrivacyZoneRequest>
{
    private const int _nameMaxLength = 40;
    private const short _minRadiusM = 100;
    private const short _maxRadiusM = 1000;

    public CreatePrivacyZoneRequestValidator()
    {
        RuleFor(r => r.Name).NotEmpty().MaximumLength(_nameMaxLength);
        RuleFor(r => r.Lat).InclusiveBetween(-90, 90);
        RuleFor(r => r.Lon).InclusiveBetween(-180, 180);
        RuleFor(r => r.RadiusM).InclusiveBetween(_minRadiusM, _maxRadiusM);
    }
}
