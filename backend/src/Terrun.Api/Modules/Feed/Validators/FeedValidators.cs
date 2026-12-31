using FluentValidation;
using Terrun.Api.Modules.Feed.Contracts;

namespace Terrun.Api.Modules.Feed.Validators;

internal sealed class FeedQueryValidator : AbstractValidator<FeedQuery>
{
    public FeedQueryValidator()
    {
        RuleFor(q => q.Scope).IsInEnum();
        RuleFor(q => q.Limit).InclusiveBetween(1, FeedQuery.MaxLimit);
        RuleFor(q => q.Cursor).Must(cursor => cursor is null || FeedCursor.TryParse(cursor, out _)).WithMessage("The cursor is not valid.");
    }
}
