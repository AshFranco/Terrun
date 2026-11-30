using FluentValidation;
using Terrun.Api.Modules.Progression.Contracts;

namespace Terrun.Api.Modules.Progression.Validators;

internal sealed class ChallengeListQueryValidator : AbstractValidator<ChallengeListQuery>
{
    public ChallengeListQueryValidator()
    {
        RuleFor(q => q.Status).IsInEnum();
    }
}
