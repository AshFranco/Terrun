using FluentValidation;
using Terrun.Api.Modules.Clubs.Contracts;
using Terrun.Domain.Clubs;

namespace Terrun.Api.Modules.Clubs.Validators;

internal static class ClubRules
{
    public const int NameMinLength = 3;
    public const int NameMaxLength = 60;
    public const int DescriptionMaxLength = 500;
    public const int CityMaxLength = 80;
    public const int InviteCodeMaxLength = 16;

    public static string? NormalizeOptionalText(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    public static string NormalizeCode(string code) => code.Trim().ToUpperInvariant();
}

internal sealed class CreateClubRequestValidator : AbstractValidator<CreateClubRequest>
{
    public CreateClubRequestValidator()
    {
        RuleFor(r => r.Name)
            .Must(name => !string.IsNullOrWhiteSpace(name) && name.Trim().Length >= ClubRules.NameMinLength)
            .WithMessage($"The club name must be at least {ClubRules.NameMinLength} characters.")
            .Must(name => name is null || name.Trim().Length <= ClubRules.NameMaxLength)
            .WithMessage($"The club name cannot exceed {ClubRules.NameMaxLength} characters.");

        RuleFor(r => r.Description).MaximumLength(ClubRules.DescriptionMaxLength);
        RuleFor(r => r.City).MaximumLength(ClubRules.CityMaxLength);
        RuleFor(r => r.Privacy).IsInEnum();
    }
}

internal sealed class UpdateClubRequestValidator : AbstractValidator<UpdateClubRequest>
{
    public UpdateClubRequestValidator()
    {
        When(r => r.Has(nameof(UpdateClubRequest.Name)), () =>
            RuleFor(r => r.Name)
                .Must(name => !string.IsNullOrWhiteSpace(name) && name.Trim().Length >= ClubRules.NameMinLength)
                .WithMessage($"The club name must be at least {ClubRules.NameMinLength} characters.")
                .Must(name => name is null || name.Trim().Length <= ClubRules.NameMaxLength)
                .WithMessage($"The club name cannot exceed {ClubRules.NameMaxLength} characters."));

        RuleFor(r => r.Description).MaximumLength(ClubRules.DescriptionMaxLength);
        RuleFor(r => r.City).MaximumLength(ClubRules.CityMaxLength);

        When(r => r.Has(nameof(UpdateClubRequest.Privacy)), () =>
            RuleFor(r => r.Privacy).NotNull().IsInEnum());
    }
}

internal sealed class JoinClubByCodeRequestValidator : AbstractValidator<JoinClubByCodeRequest>
{
    public JoinClubByCodeRequestValidator()
    {
        RuleFor(r => r.Code)
            .Must(code => !string.IsNullOrWhiteSpace(code))
            .WithMessage("The invite code is required.")
            .Must(code => code is null || code.Trim().Length <= ClubRules.InviteCodeMaxLength)
            .WithMessage($"The invite code cannot exceed {ClubRules.InviteCodeMaxLength} characters.");
    }
}

internal sealed class UpdateClubMemberRequestValidator : AbstractValidator<UpdateClubMemberRequest>
{
    public UpdateClubMemberRequestValidator()
    {
        When(r => r.Has(nameof(UpdateClubMemberRequest.Role)), () =>
            RuleFor(r => r.Role).NotNull().IsInEnum());

        When(r => r.Has(nameof(UpdateClubMemberRequest.Status)), () =>
            RuleFor(r => r.Status)
                .Must(status => status == ClubMemberStatus.Active)
                .WithMessage("Pending requests can only be approved to active."));
    }
}
