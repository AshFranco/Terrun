using FluentValidation;
using Terrun.Api.Modules.Equipment.Contracts;

namespace Terrun.Api.Modules.Equipment.Validators;

internal static class ShoeRules
{
    public const int BrandMaxLength = 40;
    public const int ModelMaxLength = 60;
    public const int NicknameMaxLength = 40;
    public const int MaxInitialDistanceM = 5_000_000;
    public const short MinRetirementKm = 100;
    public const short MaxRetirementKm = 5_000;
}

internal sealed class CreateShoeRequestValidator : AbstractValidator<CreateShoeRequest>
{
    public CreateShoeRequestValidator()
    {
        RuleFor(r => r.Brand).NotEmpty().MaximumLength(ShoeRules.BrandMaxLength);
        RuleFor(r => r.Model).NotEmpty().MaximumLength(ShoeRules.ModelMaxLength);
        RuleFor(r => r.Nickname).MaximumLength(ShoeRules.NicknameMaxLength);
        RuleFor(r => r.InitialDistanceM).InclusiveBetween(0, ShoeRules.MaxInitialDistanceM);
        RuleFor(r => r.RetirementKm).InclusiveBetween(ShoeRules.MinRetirementKm, ShoeRules.MaxRetirementKm);
    }
}

internal sealed class UpdateShoeRequestValidator : AbstractValidator<UpdateShoeRequest>
{
    public UpdateShoeRequestValidator()
    {
        When(r => r.Has(nameof(UpdateShoeRequest.Brand)), () => RuleFor(r => r.Brand).NotEmpty().MaximumLength(ShoeRules.BrandMaxLength));
        When(r => r.Has(nameof(UpdateShoeRequest.Model)), () => RuleFor(r => r.Model).NotEmpty().MaximumLength(ShoeRules.ModelMaxLength));
        RuleFor(r => r.Nickname).MaximumLength(ShoeRules.NicknameMaxLength);
        When(r => r.Has(nameof(UpdateShoeRequest.InitialDistanceM)), () =>
            RuleFor(r => r.InitialDistanceM).NotNull().InclusiveBetween(0, ShoeRules.MaxInitialDistanceM));
        When(r => r.Has(nameof(UpdateShoeRequest.RetirementKm)), () =>
            RuleFor(r => r.RetirementKm).NotNull().InclusiveBetween(ShoeRules.MinRetirementKm, ShoeRules.MaxRetirementKm));
        When(r => r.Has(nameof(UpdateShoeRequest.IsDefault)), () => RuleFor(r => r.IsDefault).NotNull());
        When(r => r.Has(nameof(UpdateShoeRequest.IsRetired)), () => RuleFor(r => r.IsRetired).NotNull());
    }
}
