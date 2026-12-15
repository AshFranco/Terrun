using FluentValidation;
using Terrun.Api.Modules.Progression.Contracts;

namespace Terrun.Api.Modules.Progression.Validators;

internal sealed class XpListQueryValidator : AbstractValidator<XpListQuery>
{
    public XpListQueryValidator()
    {
        RuleFor(q => q.Limit).InclusiveBetween(1, XpListQuery.MaxLimit);
        RuleFor(q => q.Cursor).GreaterThan(0).When(q => q.Cursor is not null);
    }
}
